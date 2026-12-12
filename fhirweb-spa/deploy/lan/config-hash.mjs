import { createHash } from 'node:crypto';
import { loadEnv } from 'vite';

const env = loadEnv('lan', process.cwd(), 'VITE_');
const origin = 'https://192.168.10.115';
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
    console.error(`${key} must be ${value} for the LAN deployment.`);
    process.exit(1);
  }
}
if (!env.VITE_OIDC_CLIENT_ID || env.VITE_API_KEY) {
  console.error('Set VITE_OIDC_CLIENT_ID and do not include VITE_API_KEY.');
  process.exit(1);
}

const settings = Object.entries(env).sort(([a], [b]) => a.localeCompare(b));
console.log(createHash('sha256').update(JSON.stringify(settings)).digest('hex'));
