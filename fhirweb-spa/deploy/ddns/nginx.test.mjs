import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';

const scriptDir = dirname(fileURLToPath(import.meta.url));

test('bootstrap serves only the ACME challenge for the configured hostname', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'fhirweb-ddns-bootstrap-'));
  chmodSync(root, 0o755);
  let proxy;
  t.after(() => {
    if (proxy) spawnSync('docker', ['rm', '-f', proxy], { stdio: 'ignore' });
    rmSync(root, { recursive: true, force: true });
  });
  mkdirSync(join(root, '.well-known/acme-challenge'), { recursive: true });
  writeFileSync(join(root, '.well-known/acme-challenge/probe'), 'challenge');
  proxy = execFileSync('docker', [
    'run', '-d', '--rm', '-p', '127.0.0.1::9080',
    '-e', 'DDNS_HOSTNAME=example.ddns.net', '-e', 'NGINX_ENVSUBST_FILTER=^DDNS_HOSTNAME$',
    '--mount', `type=bind,src=${root},dst=/var/lib/letsencrypt,readonly`,
    '--mount', `type=bind,src=${join(scriptDir, 'bootstrap.conf.template')},dst=/etc/nginx/templates/default.conf.template,readonly`,
    'nginx:1.28.2-alpine',
  ], { encoding: 'utf8' }).trim();
  execFileSync('docker', ['exec', proxy, 'nginx', '-t'], { stdio: 'ignore' });
  const port = execFileSync('docker', ['port', proxy, '9080/tcp'], { encoding: 'utf8' })
    .trim().split(':').at(-1);
  const args = ['--noproxy', '*', '--silent', '--show-error', '--max-time', '10',
    '--resolve', `example.ddns.net:${port}:127.0.0.1`];
  assert.equal(execFileSync('curl', [...args, `http://example.ddns.net:${port}/.well-known/acme-challenge/probe`], { encoding: 'utf8' }), 'challenge');
  assert.equal(execFileSync('curl', [...args, '-o', '/dev/null', '-w', '%{http_code}', `http://example.ddns.net:${port}/smartapp/`], { encoding: 'utf8' }), '404');
  const spoofed = spawnSync('curl', [...args, '-H', 'Host: 192.168.10.115', `http://example.ddns.net:${port}/`], { encoding: 'utf8' });
  assert.notEqual(spoofed.status, 0);
});

test('DDNS NGINX serves approved routes and refreshes recreated upstream addresses', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'fhirweb-ddns-test-'));
  const network = basename(root).toLowerCase();
  let upstream;
  let proxy;
  let replacement;
  t.after(() => {
    for (const id of [proxy, upstream, replacement]) {
      if (id) spawnSync('docker', ['rm', '-f', id], { stdio: 'ignore' });
    }
    spawnSync('docker', ['network', 'rm', network], { stdio: 'ignore' });
    rmSync(root, { recursive: true, force: true });
  });
  const certDir = join(root, 'certs');
  const siteDir = join(root, 'site');
  const webroot = join(root, 'webroot');
  mkdirSync(join(certDir, 'live/example.ddns.net'), { recursive: true });
  mkdirSync(join(webroot, '.well-known/acme-challenge'), { recursive: true });
  writeFileSync(join(webroot, '.well-known/acme-challenge/probe'), 'challenge');
  mkdirSync(join(siteDir, 'releases/test/smartapp'), { recursive: true });
  symlinkSync('releases/test', join(siteDir, 'current'));
  writeFileSync(join(siteDir, 'releases/test/smartapp/index.html'), 'DDNS application');
  const mockConf = join(root, 'mock.conf');
  writeFileSync(mockConf, 'server { listen 8080; location / { default_type text/plain; return 200 "$request_method|$request_uri|$http_x_forwarded_proto|$http_x_forwarded_host|$http_x_forwarded_port"; } }\n');
  execFileSync('openssl', [
    'req', '-x509', '-nodes', '-days', '1', '-newkey', 'rsa:2048',
    '-keyout', join(certDir, 'live/example.ddns.net/privkey.pem'), '-out', join(certDir, 'live/example.ddns.net/fullchain.pem'),
    '-subj', '/CN=test', '-addext', 'subjectAltName=DNS:example.ddns.net',
  ], { stdio: 'ignore' });

  execFileSync('docker', ['network', 'create', network], { stdio: 'ignore' });
  upstream = execFileSync('docker', [
    'run', '-d', '--rm', '--network', network, '--network-alias', 'fhir-server',
    '--network-alias', 'keycloak',
    '--mount', `type=bind,src=${mockConf},dst=/etc/nginx/conf.d/default.conf,readonly`,
    'nginx:1.28.2-alpine',
  ], { encoding: 'utf8' }).trim();
  proxy = execFileSync('docker', [
    'run', '-d', '--rm', '--network', network, '-p', '127.0.0.1::9443', '-p', '127.0.0.1::9080',
    '-e', 'DDNS_HOSTNAME=example.ddns.net', '-e', 'NGINX_ENVSUBST_FILTER=^DDNS_HOSTNAME$',
    '--mount', `type=bind,src=${certDir},dst=/etc/letsencrypt,readonly`,
    '--mount', `type=bind,src=${webroot},dst=/var/lib/letsencrypt,readonly`,
    '--mount', `type=bind,src=${siteDir},dst=/srv/fhirweb,readonly`,
    '--mount', `type=bind,src=${join(scriptDir, 'nginx.conf.template')},dst=/etc/nginx/templates/default.conf.template,readonly`,
    'nginx:1.28.2-alpine',
  ], { encoding: 'utf8' }).trim();
  execFileSync('docker', ['exec', proxy, 'nginx', '-t'], { stdio: 'ignore' });
  const port = execFileSync('docker', ['port', proxy, '9443/tcp'], { encoding: 'utf8' })
    .trim().split(':').at(-1);
  const args = (path) => [
    '--noproxy', '*', '--silent', '--show-error', '--max-time', '10',
    '--retry', '5', '--retry-connrefused', '--retry-delay', '1',
    '--cacert', join(certDir, 'live/example.ddns.net/fullchain.pem'), '--resolve', `example.ddns.net:${port}:127.0.0.1`,
    '--write-out', '\n%{http_code}', `https://example.ddns.net:${port}${path}`,
  ];
  const request = (path, extra = []) => execFileSync('curl', [...args(path), ...extra], { encoding: 'utf8' });

  assert.equal(request('/smartapp/login'), 'DDNS application\n200');
  assert.match(request('/smartapp/missing.js.map'), /\n404$/);
  assert.match(request('/api/unknown'), /\n404$/);
  assert.match(request('/api/agent/AgentMission/x/heartbeat'), /\n404$/);
  assert.equal(request('/fhir', ['-X', 'POST']), 'POST|/fhir|https|example.ddns.net|443\n200');
  assert.equal(request('/api/events/stream'), 'GET|/api/events/stream|https|example.ddns.net|443\n200');
  assert.equal(request('/realms/default/test'), 'GET|/realms/default/test|https|example.ddns.net|443\n200');
  assert.equal(request('/resources/test.css'), 'GET|/resources/test.css|https|example.ddns.net|443\n200');
  assert.match(request('/realms/master/test'), /\n404$/);
  assert.match(request('/admin/master/console/'), /\n404$/);
  const headers = execFileSync('curl', [...args('/smartapp'), '-I'], { encoding: 'utf8' });
  assert.match(headers, /location: \/smartapp\//i);
  assert.doesNotMatch(headers, /location: .*:9443/i);
  const spoofed = spawnSync('curl', [...args('/smartapp/login'), '-H', 'Host: 192.168.10.115'], { encoding: 'utf8' });
  assert.notEqual(spoofed.status, 0);
  assert.doesNotMatch(spoofed.stdout, /DDNS application/);
  const httpPort = execFileSync('docker', ['port', proxy, '9080/tcp'], { encoding: 'utf8' })
    .trim().split(':').at(-1);
  const http = (path, extra = []) => execFileSync('curl', [
    '--noproxy', '*', '--silent', '--show-error', '--max-time', '10',
    '--resolve', `example.ddns.net:${httpPort}:127.0.0.1`, ...extra,
    `http://example.ddns.net:${httpPort}${path}`,
  ], { encoding: 'utf8' });
  assert.equal(http('/.well-known/acme-challenge/probe'), 'challenge');
  assert.match(http('/smartapp/login', ['-I']), /location: https:\/\/example\.ddns\.net\/smartapp\/login/i);

  const replacementConf = join(root, 'replacement.conf');
  writeFileSync(replacementConf, 'server { listen 8080; location / { return 200 "replacement-keycloak"; } }\n');
  replacement = execFileSync('docker', [
    'run', '-d', '--rm', '--network', network, '--network-alias', 'keycloak',
    '--mount', `type=bind,src=${replacementConf},dst=/etc/nginx/conf.d/default.conf,readonly`,
    'nginx:1.28.2-alpine',
  ], { encoding: 'utf8' }).trim();
  execFileSync('docker', ['network', 'disconnect', network, upstream]);
  execFileSync('docker', ['network', 'connect', '--alias', 'fhir-server', network, upstream]);
  let response;
  for (let attempt = 0; attempt < 20; attempt++) {
    response = request('/realms/default/test');
    if (response === 'replacement-keycloak\n200') break;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  assert.equal(response, 'replacement-keycloak\n200');
  assert.equal(request('/fhir'), 'GET|/fhir|https|example.ddns.net|443\n200');
  request('/fhir?access_token=must-not-be-logged');
  const logs = execFileSync('docker', ['logs', proxy], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const entries = logs.split('\n').filter((line) => line.startsWith('{"time":')).map((line) => JSON.parse(line));
  assert.ok(entries.some((entry) => entry.path === '/fhir' && entry.method === 'GET' &&
    entry.status === 200 && entry.upstream_status === '200' && entry.upstream && entry.client_ip));
  assert.doesNotMatch(logs, /must-not-be-logged/);
});
