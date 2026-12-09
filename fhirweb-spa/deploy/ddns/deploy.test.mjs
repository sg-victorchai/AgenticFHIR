import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, symlinkSync, readFileSync, readlinkSync, rmSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';

const scriptDir = dirname(fileURLToPath(import.meta.url));

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'fhirweb-ddns-deploy-test-'));
  const spa = join(root, 'spa');
  const deployment = join(root, 'deployment');
  const cert = join(root, 'certs');
  const bin = join(root, 'bin');
  mkdirSync(join(spa, 'deploy/ddns'), { recursive: true });
  mkdirSync(join(spa, 'node_modules/.bin'), { recursive: true });
  mkdirSync(join(deployment, 'releases/old/smartapp'), { recursive: true });
  mkdirSync(join(cert, 'live/example.ddns.net'), { recursive: true });
  mkdirSync(bin);
  copyFileSync(join(scriptDir, 'deploy.sh'), join(spa, 'deploy/ddns/deploy.sh'));
  writeFileSync(join(spa, '.env.ddns.local'), 'test');
  writeFileSync(join(spa, 'node_modules/.bin/vite'), '', { mode: 0o755 });
  writeFileSync(join(cert, 'live/example.ddns.net/fullchain.pem'), '');
  writeFileSync(join(cert, 'live/example.ddns.net/privkey.pem'), '');
  writeFileSync(join(deployment, 'releases/old/config.sha256'), 'same\n');
  writeFileSync(join(deployment, 'releases/old/smartapp/release.txt'), 'old\n');
  symlinkSync('releases/old', join(deployment, 'current'));
  const commands = {
    node: '#!/bin/sh\nprintf "%s\\n" "${TEST_CONFIG_HASH:-same}"\n',
    docker: '#!/bin/sh\nprintf "%s\\n" "$*" >> "$TEST_DOCKER_LOG"\ncase "$*" in *"certbot/certbot:v5.10.0"*) case "$*" in *"sh state "*) echo "${TEST_CERT_STATE:-present}";; *"sh validate "*) [ "${TEST_BAD_CERT:-0}" = 0 ] || exit 1;; esac;; *"certbot renew"*) [ "${TEST_RENEW_FAIL:-0}" = 0 ] || exit 1;; *"port nginx "*) [ "${TEST_MISSING_PORT:-0}" = 1 ] || echo "0.0.0.0:9443";; *"ps -q --status running nginx"*) echo running;; *"ps -q --status running bootstrap"*) [ "${TEST_BOOTSTRAP_RUNNING:-0}" = 0 ] || echo running;; esac\n',
    npm: '#!/bin/bash\nwhile (($#)); do if [[ "$1" == "--outDir" ]]; then shift; mkdir -p "$1"; echo html > "$1/index.html"; echo map > "$1/app.js.map"; exit 0; fi; shift; done\nexit 1\n',
    curl: '#!/bin/bash\ncase "$*" in *openid-configuration*) [ "${TEST_KEYCLOAK_DOWN:-0}" = 0 ] || exit 22;; *"/fhir/metadata"*) [ "${TEST_FHIR_DOWN:-0}" = 0 ] || exit 22;; esac\nif [[ "$*" == *"/release.txt"* ]]; then value=$(cat "$DDNS_DEPLOY_DIR/current/smartapp/release.txt"); if [[ "${TEST_FAIL_NEW:-0}" == 1 && "$value" != old ]]; then exit 1; fi; echo "$value"; fi\n',
    sleep: '#!/bin/sh\nexit 0\n',
  };
  for (const [name, content] of Object.entries(commands)) {
    writeFileSync(join(bin, name), content, { mode: 0o755 });
  }
  const env = {
    ...process.env, PATH: `${bin}:${process.env.PATH}`, DDNS_HOSTNAME: 'example.ddns.net',
    DDNS_DEPLOY_DIR: deployment, DDNS_CERT_DIR: cert, DDNS_WEBROOT: join(root, 'webroot'),
    TEST_DOCKER_LOG: join(root, 'docker.log'),
  };
  const run = (action, extra = {}) => spawnSync('bash', ['deploy/ddns/deploy.sh', action], {
    cwd: spa, env: { ...env, ...extra }, encoding: 'utf8',
  });
  return { root, deployment, cert, bin, run, log: env.TEST_DOCKER_LOG };
}

test('DDNS setup uses its own Compose project and does not publish source maps', (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  unlinkSync(join(f.deployment, 'current'));
  const result = f.run('setup');
  assert.equal(result.status, 0, result.stderr);
  const target = readlinkSync(join(f.deployment, 'current'));
  assert.match(target, /^releases\/release\./);
  assert.throws(() => readFileSync(join(f.deployment, target, 'smartapp/app.js.map')));
  const log = readFileSync(f.log, 'utf8');
  assert.match(log, /-p agenticfhir-ddns/);
  assert.doesNotMatch(log, /agenticfhir-lan|\b(down|restart)\b/);
});

test('DDNS update rolls back if the new release fails verification', (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  const result = f.run('update', { TEST_FAIL_NEW: '1' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /restored old/);
  assert.equal(readlinkSync(join(f.deployment, 'current')), 'releases/old');
  assert.doesNotMatch(readFileSync(f.log, 'utf8'), /\b(up|restart|down)\b/);
});

test('DDNS start recovers ports without rebuilding or changing the existing release', (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  writeFileSync(join(f.bin, 'npm'), '#!/bin/sh\nexit 99\n', { mode: 0o755 });
  const result = f.run('start');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readlinkSync(join(f.deployment, 'current')), 'releases/old');
  const log = readFileSync(f.log, 'utf8');
  assert.match(log, /stop bootstrap[\s\S]*up -d --no-deps --force-recreate nginx/);
  assert.match(log, /port nginx 9080/);
  assert.match(log, /port nginx 9443/);
  assert.doesNotMatch(log, /certbot certonly|agenticfhir-lan|agenticfhir-wan/);
});

test('DDNS start refuses missing releases and changed build configuration before restarting', (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  assert.match(f.run('start', { TEST_CONFIG_HASH: 'different' }).stderr, /configuration changed/);
  unlinkSync(join(f.deployment, 'current'));
  assert.match(f.run('start').stderr, /No existing DDNS release/);
  assert.doesNotMatch(readFileSync(f.log, 'utf8'), /stop bootstrap|up -d/);
});

test('DDNS start detects missing published ports', (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  const result = f.run('start', { TEST_MISSING_PORT: '1' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /no published host port 9080/);
});

test('DDNS start reports unavailable dependencies separately from the running SPA', (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  for (const [extra, expected] of [
    [{ TEST_KEYCLOAK_DOWN: '1' }, /Keycloak discovery is unavailable/],
    [{ TEST_FHIR_DOWN: '1' }, /FHIR metadata is unavailable/],
  ]) {
    const result = f.run('start', extra);
    assert.notEqual(result.status, 0);
    assert.match(result.stdout, /DDNS SPA old is available/);
    assert.match(result.stderr, expected);
    assert.match(result.stderr, /No backend services were changed/);
  }
});

test('DDNS configuration must match the hostname and must not contain an API key', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'fhirweb-ddns-config-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('VITE_')));
  env.DDNS_HOSTNAME = 'example.ddns.net';
  const profile = readFileSync(join(scriptDir, 'env.example'), 'utf8');
  const configFile = join(root, '.env.ddns.local');
  const check = () => spawnSync(process.execPath, [join(scriptDir, 'config-hash.mjs')], {
    cwd: root, env, encoding: 'utf8',
  });
  writeFileSync(configFile, profile);
  assert.equal(check().status, 0);
  writeFileSync(configFile, profile.replace('https://example.ddns.net/fhir', 'http://localhost:8080/fhir'));
  assert.match(check().stderr, /VITE_FHIR_BASE_URL/);
  writeFileSync(configFile, `${profile}\nVITE_API_KEY=unsafe\n`);
  assert.match(check().stderr, /VITE_API_KEY/);
  env.DDNS_HOSTNAME = 'invalid';
  assert.match(check().stderr, /lowercase DNS hostname/);
  env.DDNS_HOSTNAME = 'example.ddns.net;evil';
  assert.match(check().stderr, /lowercase DNS hostname/);
});

test('DDNS setup refuses to run while the bootstrap server owns the HTTP port', (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  unlinkSync(join(f.deployment, 'current'));
  const result = f.run('setup', { TEST_BOOTSTRAP_RUNNING: '1' });
  assert.match(result.stderr, /Stop the bootstrap/);
  assert.doesNotMatch(readFileSync(f.log, 'utf8'), /up -d nginx/);
});

test('DDNS setup rejects a certificate for another hostname', (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  unlinkSync(join(f.deployment, 'current'));
  const result = f.run('setup', { TEST_BAD_CERT: '1' });
  assert.match(result.stderr, /does not match/);
  assert.doesNotMatch(readFileSync(f.log, 'utf8'), /up -d nginx/);
});

test('DDNS issue refuses an existing root-owned certificate lineage', (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  const result = f.run('issue', { TEST_BOOTSTRAP_RUNNING: '1' });
  assert.match(result.stderr, /Certificate already exists/);
  assert.doesNotMatch(readFileSync(f.log, 'utf8'), /certbot certonly/);
});

test('DDNS setup can validate a root-owned certificate store without changing its permissions', { skip: process.getuid?.() === 0 }, (t) => {
  const f = fixture();
  const docker = execFileSync('which', ['docker'], { encoding: 'utf8' }).trim();
  const mount = `type=bind,src=${f.cert},dst=/store`;
  t.after(() => {
    spawnSync(docker, ['run', '--rm', '--mount', mount, '--entrypoint', 'sh',
      'certbot/certbot:v5.10.0', '-c', `chown -R ${process.getuid()}:${process.getgid()} /store/live`]);
    rmSync(f.root, { recursive: true, force: true });
  });
  execFileSync('openssl', ['req', '-x509', '-nodes', '-days', '1', '-newkey', 'rsa:2048',
    '-keyout', join(f.cert, 'live/example.ddns.net/privkey.pem'),
    '-out', join(f.cert, 'live/example.ddns.net/fullchain.pem'),
    '-subj', '/CN=example.ddns.net', '-addext', 'subjectAltName=DNS:example.ddns.net',
  ], { stdio: 'ignore' });
  execFileSync(docker, ['run', '--rm', '--mount', mount, '--entrypoint', 'sh',
    'certbot/certbot:v5.10.0', '-c', 'chown -R 0:0 /store/live && chmod 700 /store/live'], { stdio: 'ignore' });
  writeFileSync(join(f.bin, 'docker'), `#!/bin/sh
case "$*" in
  *certbot/certbot:v5.10.0*) exec "${docker}" "$@" ;;
  *"ps -q --status running nginx"*) echo running ;;
esac
`, { mode: 0o755 });
  unlinkSync(join(f.deployment, 'current'));
  const result = f.run('setup');
  assert.equal(result.status, 0, result.stderr);
  assert.throws(() => readFileSync(join(f.cert, 'live/example.ddns.net/fullchain.pem')), /EACCES/);
});

test('DDNS renewal reloads NGINX only after a successful renewal check', (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  assert.equal(f.run('renew', { TEST_RENEW_FAIL: '1' }).status, 1);
  assert.doesNotMatch(readFileSync(f.log, 'utf8'), /nginx -s reload/);
  assert.equal(f.run('renew').status, 0);
  const log = readFileSync(f.log, 'utf8');
  assert.match(log, /nginx -t[\s\S]*nginx -s reload/);
});
