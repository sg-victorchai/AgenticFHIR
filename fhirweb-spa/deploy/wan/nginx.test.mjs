import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';

const scriptDir = dirname(fileURLToPath(import.meta.url));

test('WAN NGINX serves the SPA and forwards approved routes without leaking the internal port', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'fhirweb-wan-test-'));
  const network = basename(root).toLowerCase();
  let upstream;
  let proxy;
  t.after(() => {
    for (const id of [proxy, upstream]) {
      if (id) spawnSync('docker', ['rm', '-f', id], { stdio: 'ignore' });
    }
    spawnSync('docker', ['network', 'rm', network], { stdio: 'ignore' });
    rmSync(root, { recursive: true, force: true });
  });
  const certDir = join(root, 'certs');
  const siteDir = join(root, 'site');
  mkdirSync(certDir);
  mkdirSync(join(siteDir, 'releases/test/smartapp'), { recursive: true });
  symlinkSync('releases/test', join(siteDir, 'current'));
  writeFileSync(join(siteDir, 'releases/test/smartapp/index.html'), 'WAN application');
  const mockConf = join(root, 'mock.conf');
  writeFileSync(mockConf, 'server { listen 8080; location / { default_type text/plain; return 200 "$request_method|$request_uri|$http_x_forwarded_proto|$http_x_forwarded_host|$http_x_forwarded_port"; } }\n');
  execFileSync('openssl', [
    'req', '-x509', '-nodes', '-days', '1', '-newkey', 'rsa:2048',
    '-keyout', join(certDir, 'lan.key'), '-out', join(certDir, 'lan.crt'),
    '-subj', '/CN=test', '-addext', 'subjectAltName=IP:203.0.113.42',
  ], { stdio: 'ignore' });

  execFileSync('docker', ['network', 'create', network], { stdio: 'ignore' });
  upstream = execFileSync('docker', [
    'run', '-d', '--rm', '--network', network, '--network-alias', 'fhir-server',
    '--network-alias', 'keycloak',
    '--mount', `type=bind,src=${mockConf},dst=/etc/nginx/conf.d/default.conf,readonly`,
    'nginx:1.28.2-alpine',
  ], { encoding: 'utf8' }).trim();
  proxy = execFileSync('docker', [
    'run', '-d', '--rm', '--network', network, '-p', '127.0.0.1::8443',
    '-e', 'WAN_PUBLIC_IP=203.0.113.42', '-e', 'NGINX_ENVSUBST_FILTER=^WAN_PUBLIC_IP',
    '--mount', `type=bind,src=${certDir},dst=/etc/nginx/tls,readonly`,
    '--mount', `type=bind,src=${siteDir},dst=/srv/fhirweb,readonly`,
    '--mount', `type=bind,src=${join(scriptDir, 'nginx.conf.template')},dst=/etc/nginx/templates/default.conf.template,readonly`,
    'nginx:1.28.2-alpine',
  ], { encoding: 'utf8' }).trim();
  execFileSync('docker', ['exec', proxy, 'nginx', '-t'], { stdio: 'ignore' });
  const port = execFileSync('docker', ['port', proxy, '8443/tcp'], { encoding: 'utf8' })
    .trim().split(':').at(-1);
  const args = (path) => [
    '--noproxy', '*', '--silent', '--show-error', '--max-time', '10',
    '--retry', '5', '--retry-connrefused', '--retry-delay', '1',
    '--cacert', join(certDir, 'lan.crt'), '--resolve', `203.0.113.42:${port}:127.0.0.1`,
    '--write-out', '\n%{http_code}', `https://203.0.113.42:${port}${path}`,
  ];
  const request = (path, extra = []) => execFileSync('curl', [...args(path), ...extra], { encoding: 'utf8' });

  assert.equal(request('/smartapp/login'), 'WAN application\n200');
  assert.match(request('/smartapp/missing.js.map'), /\n404$/);
  assert.match(request('/api/unknown'), /\n404$/);
  assert.match(request('/api/agent/AgentMission/x/heartbeat'), /\n404$/);
  assert.equal(request('/fhir', ['-X', 'POST']), 'POST|/fhir|https|203.0.113.42|443\n200');
  assert.equal(request('/api/events/stream'), 'GET|/api/events/stream|https|203.0.113.42|443\n200');
  assert.equal(request('/realms/default/test'), 'GET|/realms/default/test|https|203.0.113.42|443\n200');
  assert.equal(request('/resources/test.css'), 'GET|/resources/test.css|https|203.0.113.42|443\n200');
  const headers = execFileSync('curl', [...args('/smartapp'), '-I'], { encoding: 'utf8' });
  assert.match(headers, /location: \/smartapp\//i);
  assert.doesNotMatch(headers, /location: .*:8443/i);
  const spoofed = spawnSync('curl', [...args('/smartapp/login'), '-H', 'Host: 192.168.10.115'], { encoding: 'utf8' });
  assert.notEqual(spoofed.status, 0);
  assert.doesNotMatch(spoofed.stdout, /WAN application/);
});
