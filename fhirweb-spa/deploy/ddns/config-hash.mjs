import { createHash } from 'node:crypto';
import { loadEnv } from 'vite';

const hostname = process.env.DDNS_HOSTNAME;
const labels = hostname?.split('.') || [];
if (!hostname || hostname.length > 253 || labels.length < 2 ||
    labels.some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
    !/[a-z]/.test(labels.at(-1))) {
  console.error('Set DDNS_HOSTNAME to a lowercase DNS hostname.');
  process.exit(1);
}

const env = loadEnv('ddns', process.cwd(), 'VITE_');
const origin = `https://${hostname}`;
const required = {
  VITE_FHIR_BASE_URL: `${origin}/fhir`,
  VITE_AGENT_API_BASE_URL: origin,
  VITE_SSE_BASE_URL: origin,
  VITE_OIDC_AUTHORITY: `${origin}/realms/default`,
  VITE_OIDC_REDIRECT_URI: `${origin}/smartapp/callback`,
  VITE_OIDC_SILENT_REDIRECT_URI: `${origin}/smartapp/silent-renew`,
  VITE_OIDC_POST_LOGOUT_REDIRECT_URI: `${origin}/smartapp/login`,
};

for (const [key, value] of Object.entries(required)) {
  if (env[key] !== value) {
    console.error(`${key} must be ${value} for the DDNS deployment.`);
    process.exit(1);
  }
}
if (!env.VITE_OIDC_CLIENT_ID || env.VITE_API_KEY) {
  console.error('Set VITE_OIDC_CLIENT_ID and do not include VITE_API_KEY.');
  process.exit(1);
}

const settings = Object.entries(env).sort(([a], [b]) => a.localeCompare(b));
console.log(createHash('sha256').update(JSON.stringify(settings)).digest('hex'));
