import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, symlinkSync, readFileSync, readlinkSync, rmSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const scriptDir = dirname(fileURLToPath(import.meta.url));

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'fhirweb-wan-deploy-test-'));
  const spa = join(root, 'spa');
  const deployment = join(root, 'deployment');
  const cert = join(root, 'certs');
  const bin = join(root, 'bin');
  mkdirSync(join(spa, 'deploy/wan'), { recursive: true });
  mkdirSync(join(spa, 'node_modules/.bin'), { recursive: true });
  mkdirSync(join(deployment, 'releases/old/smartapp'), { recursive: true });
  mkdirSync(cert);
  mkdirSync(bin);
  copyFileSync(join(scriptDir, 'deploy.sh'), join(spa, 'deploy/wan/deploy.sh'));
  writeFileSync(join(spa, '.env.wan.local'), 'test');
  writeFileSync(join(spa, 'node_modules/.bin/vite'), '', { mode: 0o755 });
  writeFileSync(join(cert, 'lan.crt'), '');
  writeFileSync(join(cert, 'lan.key'), '');
  writeFileSync(join(deployment, 'releases/old/config.sha256'), 'same\n');
  writeFileSync(join(deployment, 'releases/old/smartapp/release.txt'), 'old\n');
  symlinkSync('releases/old', join(deployment, 'current'));
  const commands = {
    openssl: '#!/bin/sh\nexit 0\n',
    node: '#!/bin/sh\nprintf "%s\\n" "${TEST_CONFIG_HASH:-same}"\n',
    docker: '#!/bin/sh\nprintf "%s\\n" "$*" >> "$TEST_DOCKER_LOG"\ncase "$*" in *"ps -q --status running nginx"*) echo running;; esac\n',
    npm: '#!/bin/bash\nwhile (($#)); do if [[ "$1" == "--outDir" ]]; then shift; mkdir -p "$1"; echo html > "$1/index.html"; echo map > "$1/app.js.map"; exit 0; fi; shift; done\nexit 1\n',
    curl: '#!/bin/bash\nif [[ "$*" == *"/release.txt"* ]]; then value=$(cat "$WAN_DEPLOY_DIR/current/smartapp/release.txt"); if [[ "${TEST_FAIL_NEW:-0}" == 1 && "$value" != old ]]; then exit 1; fi; echo "$value"; fi\n',
  };
  for (const [name, content] of Object.entries(commands)) {
    writeFileSync(join(bin, name), content, { mode: 0o755 });
  }
  const env = {
    ...process.env, PATH: `${bin}:${process.env.PATH}`, WAN_PUBLIC_IP: '203.0.113.42',
    WAN_DEPLOY_DIR: deployment, LAN_CERT_DIR: cert, TEST_DOCKER_LOG: join(root, 'docker.log'),
  };
  const run = (action, extra = {}) => spawnSync('bash', ['deploy/wan/deploy.sh', action], {
    cwd: spa, env: { ...env, ...extra }, encoding: 'utf8',
  });
  return { root, deployment, run, log: env.TEST_DOCKER_LOG };
}

test('WAN setup uses its own Compose project and does not publish source maps', (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  unlinkSync(join(f.deployment, 'current'));
  const result = f.run('setup');
  assert.equal(result.status, 0, result.stderr);
  const target = readlinkSync(join(f.deployment, 'current'));
  assert.match(target, /^releases\/release\./);
  assert.throws(() => readFileSync(join(f.deployment, target, 'smartapp/app.js.map')));
  const log = readFileSync(f.log, 'utf8');
  assert.match(log, /-p agenticfhir-wan/);
  assert.doesNotMatch(log, /agenticfhir-lan|\b(down|restart)\b/);
});

test('WAN update rolls back if the new release fails verification', (t) => {
  const f = fixture();
  t.after(() => rmSync(f.root, { recursive: true, force: true }));
  const result = f.run('update', { TEST_FAIL_NEW: '1' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /restored old/);
  assert.equal(readlinkSync(join(f.deployment, 'current')), 'releases/old');
  assert.doesNotMatch(readFileSync(f.log, 'utf8'), /\b(up|restart|down)\b/);
});

test('WAN configuration must match the public IP and must not contain an API key', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'fhirweb-wan-config-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('VITE_')));
  env.WAN_PUBLIC_IP = '203.0.113.42';
  const profile = readFileSync(join(scriptDir, 'env.example'), 'utf8');
  const configFile = join(root, '.env.wan.local');
  const check = () => spawnSync(process.execPath, [join(scriptDir, 'config-hash.mjs')], {
    cwd: root, env, encoding: 'utf8',
  });
  writeFileSync(configFile, profile);
  assert.equal(check().status, 0);
  writeFileSync(configFile, profile.replace('https://203.0.113.42/fhir', 'http://localhost:8080/fhir'));
  assert.match(check().stderr, /VITE_FHIR_BASE_URL/);
  writeFileSync(configFile, `${profile}\nVITE_API_KEY=unsafe\n`);
  assert.match(check().stderr, /VITE_API_KEY/);
  env.WAN_PUBLIC_IP = 'invalid';
  assert.match(check().stderr, /valid public IPv4/);
});
