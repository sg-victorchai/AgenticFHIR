import { getAuthenticatedHeaders } from './auth/oidc';
import { assertNoExecutableMarkup } from '../utils/jsonSafety';

export type SandboxRequestMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface SandboxRequestResult {
  status: number;
  statusText: string;
  body: string;
  runId: string | null;
}

export function sandboxRequestUrl(path: string): string {
  const input = path.trim();
  const question = input.indexOf('?');
  const pathname = question < 0 ? input : input.slice(0, question);
  const query = question < 0 ? '' : input.slice(question);
  if (
    !pathname ||
    !/^[A-Za-z0-9._~$\-/]+$/.test(pathname) ||
    /[\u0000-\u001f\u007f#]/.test(query)
  ) {
    throw new Error('Enter a safe relative FHIR path.');
  }

  let fhirPath: string;
  if (pathname === '/fhir' || pathname.startsWith('/fhir/')) {
    fhirPath = pathname;
  } else if (/^(?:r4|r4b|r5)(?:\/|$)/.test(pathname)) {
    fhirPath = `/fhir/${pathname}`;
  } else {
    throw new Error('Enter a relative path under /fhir.');
  }
  const segments = fhirPath.split('/');
  if (
    segments.some(
      (segment, index) =>
        (index > 0 && !segment && index < segments.length - 1) ||
        segment === '.' ||
        segment === '..',
    )
  ) {
    throw new Error('Enter a safe relative FHIR path.');
  }

  const base = (import.meta.env.VITE_AGENT_API_BASE_URL || '').replace(
    /\/+$/,
    '',
  );
  const baseUrl = new URL(base || '/', window.location.origin);
  if (
    !/^https?:$/.test(baseUrl.protocol) ||
    baseUrl.username ||
    baseUrl.password ||
    baseUrl.search ||
    baseUrl.hash
  ) {
    throw new Error('Invalid agent API base URL.');
  }
  const prefix = baseUrl.pathname.replace(/\/+$/, '');
  const url = new URL(`${prefix}${fhirPath}${query}`, baseUrl.origin);
  if (
    url.origin !== baseUrl.origin ||
    url.pathname !== `${prefix}${fhirPath}`
  ) {
    throw new Error('Enter a safe relative FHIR path.');
  }
  return url.href;
}

export async function sendSandboxRequest(
  changeSetId: string,
  method: SandboxRequestMethod,
  path: string,
  body: string,
): Promise<SandboxRequestResult> {
  if (!changeSetId.trim()) throw new Error('A service change set is required.');
  if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method))
    throw new Error('Invalid request method.');
  const url = sandboxRequestUrl(path);
  let parsedBody: unknown;
  if (body.trim()) {
    if (method === 'GET') throw new Error('GET requests cannot have a body.');
    try {
      parsedBody = JSON.parse(body);
    } catch {
      throw new Error('Request body must be valid JSON.');
    }
    assertNoExecutableMarkup(parsedBody);
  }
  const headers = await getAuthenticatedHeaders({
    'X-Tenant-ID': import.meta.env.VITE_TENANT_ID || 'default',
    'X-Sandbox-ID': changeSetId.trim(),
    'X-Sandbox-Via': 'PORTAL',
    Accept: 'application/fhir+json, application/json',
    ...(body.trim() ? { 'Content-Type': 'application/fhir+json' } : {}),
  });
  const response = await fetch(url, {
    method,
    headers,
    credentials: 'include',
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
    ...(body.trim() ? { body } : {}),
  });
  return {
    status: response.status,
    statusText: response.statusText,
    body: await response.text(),
    runId: response.headers.get('X-Sandbox-Run-Id'),
  };
}
