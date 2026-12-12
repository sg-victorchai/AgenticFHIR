import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, symlinkSync, readFileSync, readlinkSync, rmSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const scriptDir = dirname(fileURLToPath(import.meta.url));

test('certificate generation includes both IPs and subject without overwriting existing files', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'fhirweb-lan-cert-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const certDir = join(root, 'certs');
  const env = {
    ...process.env,
    LAN_DEPLOY_DIR: join(root, 'deployment'),
    LAN_CERT_DIR: certDir,
    LAN_PUBLIC_IP: '203.0.113.42',
  };
  const generate = (overrides = {}) => spawnSync('bash', [join(scriptDir, 'deploy.sh'), 'certificate'], {
    env: { ...env, ...overrides }, encoding: 'utf8',
  });
  const result = generate();
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /CN\s*=\s*AgentiFHIR-Web/);
  assert.match(result.stdout, /O\s*=\s*FHIR4Java Organization/);
  assert.match(result.stdout, /IP Address:192\.168\.10\.115/);
  assert.match(result.stdout, /IP Address:203\.0\.113\.42/);
  const certificate = readFileSync(join(certDir, 'lan.crt'), 'utf8');
  assert.notEqual(generate().status, 0);
  assert.equal(readFileSync(join(certDir, 'lan.crt'), 'utf8'), certificate);
  assert.notEqual(generate({ LAN_CERT_DIR: join(root, 'bad'), LAN_PUBLIC_IP: '256.0.0.1' }).status, 0);
});

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'fhirweb-lan-test-'));
  const spa = join(root, 'spa');
  const deploy = join(root, 'deployment');
  const cert = join(root, 'certs');
  const bin = join(root, 'bin');
  mkdirSync(join(spa, 'deploy/lan'), { recursive: true });
  mkdirSync(join(spa, 'node_modules/.bin'), { recursive: true });
  mkdirSync(join(deploy, 'releases/old/smartapp'), { recursive: true });
  mkdirSync(cert);
  mkdirSync(bin);
  copyFileSync(join(scriptDir, 'deploy.sh'), join(spa, 'deploy/lan/deploy.sh'));
  writeFileSync(join(spa, '.env.lan.local'), 'test');
  writeFileSync(join(spa, 'node_modules/.bin/vite'), '', { mode: 0o755 });
  writeFileSync(join(cert, 'lan.crt'), '');
  writeFileSync(join(cert, 'lan.key'), '');
  writeFileSync(join(deploy, 'releases/old/config.sha256'), 'same\n');
  writeFileSync(join(deploy, 'releases/old/smartapp/release.txt'), 'old\n');
  symlinkSync('releases/old', join(deploy, 'current'));

  const commands = {
    openssl: '#!/bin/sh\nexit 0\n',
    node: '#!/bin/sh\nprintf "%s\\n" "${TEST_CONFIG_HASH:-same}"\n',
    docker: '#!/bin/sh\nprintf "%s\\n" "$*" >> "$TEST_DOCKER_LOG"\ncase "$*" in *"ps -q --status running nginx"*) echo running;; esac\n',
    npm: '#!/bin/bash\nwhile (($#)); do if [[ "$1" == "--outDir" ]]; then shift; mkdir -p "$1"; echo html > "$1/index.html"; echo map > "$1/app.js.map"; exit 0; fi; shift; done\nexit 1\n',
    curl: '#!/bin/bash\nif [[ "$*" == *"/release.txt"* ]]; then value=$(cat "$LAN_DEPLOY_DIR/current/smartapp/release.txt"); if [[ "${TEST_FAIL_NEW:-0}" == 1 && "$value" != old ]]; then exit 1; fi; echo "$value"; fi\n',
  };
  for (const [name, content] of Object.entries(commands)) {
    writeFileSync(join(bin, name), content, { mode: 0o755 });
  }
  const env = {
    ...process.env,
    PATH: `${bin}:${process.env.PATH}`,
    LAN_DEPLOY_DIR: deploy,
    LAN_CERT_DIR: cert,
    TEST_DOCKER_LOG: join(root, 'docker.log'),
  };
  const run = (extra = {}, action = 'update') => spawnSync('bash', ['deploy/lan/deploy.sh', action], {
    cwd: spa, env: { ...env, ...extra }, encoding: 'utf8',
  });
  return { root, deploy, run, log: env.TEST_DOCKER_LOG };
}

test('full setup creates the first release and starts only the LAN service', (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  unlinkSync(join(f.deploy, 'current'));
  const result = f.run({}, 'setup');
  assert.equal(result.status, 0, result.stderr);
  assert.match(readlinkSync(join(f.deploy, 'current')), /^releases\/release\./);
  const log = readFileSync(f.log, 'utf8');
  assert.match(log, /up -d nginx/);
  assert.doesNotMatch(log, /\b(down|restart)\b/);
});

test('full setup refuses to overwrite an existing deployment', (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  const result = f.run({}, 'setup');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /already exists/);
  assert.equal(readlinkSync(join(f.deploy, 'current')), 'releases/old');
});

test('SPA update switches releases without recreating services or publishing source maps', (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  const result = f.run();
  assert.equal(result.status, 0, result.stderr);
  const target = readlinkSync(join(f.deploy, 'current'));
  assert.match(target, /^releases\/release\./);
  assert.equal(readFileSync(join(f.deploy, target, 'config.sha256'), 'utf8'), 'same\n');
  assert.throws(() => readFileSync(join(f.deploy, target, 'smartapp/app.js.map')));
  assert.doesNotMatch(readFileSync(f.log, 'utf8'), /\b(up|restart|down)\b/);
});

test('SPA update restores the previous release when verification fails', (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  const result = f.run({ TEST_FAIL_NEW: '1' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /restored old/);
  assert.equal(readlinkSync(join(f.deploy, 'current')), 'releases/old');
});

test('SPA update rejects changed build settings before switching', (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  const result = f.run({ TEST_CONFIG_HASH: 'different' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /configuration changed/);
  assert.equal(readlinkSync(join(f.deploy, 'current')), 'releases/old');
});

test('LAN build settings reject wrong origins and exposed API keys', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'fhirweb-lan-config-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !key.startsWith('VITE_')),
  );
  const profile = readFileSync(join(scriptDir, 'env.example'), 'utf8');
  const configFile = join(root, '.env.lan.local');
  const check = () => spawnSync(process.execPath, [join(scriptDir, 'config-hash.mjs')], {
    cwd: root, env, encoding: 'utf8',
  });
  writeFileSync(configFile, profile);
  assert.equal(check().status, 0);
  writeFileSync(configFile, profile.replace('https://192.168.10.115/fhir', 'http://localhost:8080/fhir'));
  assert.match(check().stderr, /VITE_FHIR_BASE_URL/);
  writeFileSync(configFile, `${profile}\nVITE_API_KEY=unsafe\n`);
  assert.match(check().stderr, /VITE_API_KEY/);
});
