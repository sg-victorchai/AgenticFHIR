import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';

const scriptDir = dirname(fileURLToPath(import.meta.url));

test('WAN test host exposes only its connectivity endpoint and preserves the LAN host', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'fhirweb-wan-test-'));
  let container;
  t.after(() => {
    if (container) execFileSync('docker', ['rm', '-f', container], { stdio: 'ignore' });
    rmSync(root, { recursive: true, force: true });
  });
  const certDir = join(root, 'certs');
  const siteDir = join(root, 'site');
  mkdirSync(certDir);
  mkdirSync(join(siteDir, 'releases/test/smartapp'), { recursive: true });
  symlinkSync('releases/test', join(siteDir, 'current'));
  writeFileSync(join(siteDir, 'releases/test/smartapp/index.html'), 'LAN application');
  execFileSync('openssl', [
    'req', '-x509', '-nodes', '-days', '1', '-newkey', 'rsa:2048',
    '-keyout', join(certDir, 'lan.key'), '-out', join(certDir, 'lan.crt'),
    '-subj', '/CN=test',
    '-addext', 'subjectAltName=IP:192.168.10.115,IP:203.0.113.42',
  ], { stdio: 'ignore' });

  container = execFileSync('docker', [
    'run', '-d', '--rm', '-p', '127.0.0.1::443', '-p', '127.0.0.1::8443',
    '--add-host', 'fhir-server:127.0.0.1', '--add-host', 'keycloak:127.0.0.1',
    '-e', 'WAN_PUBLIC_IP=203.0.113.42', '-e', 'NGINX_ENVSUBST_FILTER=^WAN_PUBLIC_IP',
    '--mount', `type=bind,src=${certDir},dst=/etc/nginx/tls,readonly`,
    '--mount', `type=bind,src=${siteDir},dst=/srv/fhirweb,readonly`,
    '--mount', `type=bind,src=${resolve(scriptDir, '../lan/nginx.conf')},dst=/etc/nginx/conf.d/default.conf,readonly`,
    '--mount', `type=bind,src=${join(scriptDir, 'nginx.conf.template')},dst=/etc/nginx/templates/wan.conf.template,readonly`,
    'nginx:1.28.2-alpine',
  ], { encoding: 'utf8' }).trim();
  execFileSync('docker', ['exec', container, 'nginx', '-t'], { stdio: 'ignore' });
  const portFor = (port) => execFileSync('docker', ['port', container, `${port}/tcp`], { encoding: 'utf8' })
    .trim().split(':').at(-1);
  const lanPort = portFor(443);
  const wanPort = portFor(8443);
  const curlArgs = (host, port, path) => [
    '--noproxy', '*', '--silent', '--show-error', '--max-time', '10',
    '--retry', '5', '--retry-connrefused', '--retry-delay', '1',
    '--cacert', join(certDir, 'lan.crt'), '--resolve', `${host}:${port}:127.0.0.1`,
    '--write-out', '\n%{http_code}', `https://${host}:${port}${path}`,
  ];
  const request = (host, port, path) => execFileSync('curl', curlArgs(host, port, path), { encoding: 'utf8' });

  assert.equal(request('203.0.113.42', wanPort, '/connection-test'), 'Connection successful\n\n200');
  for (const path of ['/smartapp/', '/api/command', '/realms/default/']) {
    assert.match(request('203.0.113.42', wanPort, path), /\n404$/);
  }
  const spoofed = spawnSync('curl', [
    ...curlArgs('203.0.113.42', wanPort, '/smartapp/login'), '-H', 'Host: 192.168.10.115',
  ], { encoding: 'utf8' });
  assert.notEqual(spoofed.status, 0);
  assert.doesNotMatch(spoofed.stdout, /LAN application/);
  assert.equal(request('192.168.10.115', lanPort, '/smartapp/login'), 'LAN application\n200');
});
