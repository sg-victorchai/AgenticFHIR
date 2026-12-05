import { getAuthenticatedHeaders } from './auth/oidc';

export interface SandboxSeed {
  runId: string;
  label?: string | null;
  replay?: boolean;
  source?: string;
  copiedFrom?: string | null;
  loaded?: Record<string, number>;
  via?: string;
  actor?: string;
  startedAt?: string;
}

export interface SandboxResetResult {
  resetRunId: string;
  deleted: Record<string, number>;
  replayed: Array<{
    seedRunId: string;
    label?: string | null;
    runId?: string;
    status: number;
    loaded?: Record<string, number>;
    error?: unknown;
  }>;
}

async function request<Result>(
  changeSetId: string,
  path: string,
  method: 'GET' | 'PATCH' | 'POST',
  body?: unknown,
): Promise<Result> {
  const base = (import.meta.env.VITE_AGENT_API_BASE_URL || '').replace(
    /\/+$/,
    '',
  );
  const headers = await getAuthenticatedHeaders({
    'X-Tenant-ID': import.meta.env.VITE_TENANT_ID || 'default',
    ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
  });
  const response = await fetch(
    `${base}/api/admin/service-change-sets/${encodeURIComponent(changeSetId)}/sandbox${path}`,
    {
      method,
      headers,
      credentials: 'include',
      signal: AbortSignal.timeout(30000),
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    },
  );
  const text = await response.text();
  let payload: any = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = { message: text };
  }
  if (!response.ok) {
    throw new Error(
      payload?.message ||
        payload?.error ||
        payload?.issue?.[0]?.diagnostics ||
        `Request failed (${response.status})`,
    );
  }
  return payload as Result;
}

export const getSandboxSeeds = (changeSetId: string) =>
  request<SandboxSeed[]>(changeSetId, '/seeds', 'GET');
export const updateSandboxSeed = (
  changeSetId: string,
  runId: string,
  update: { replay: boolean },
) =>
  request<unknown>(
    changeSetId,
    `/seeds/${encodeURIComponent(runId)}`,
    'PATCH',
    update,
  );
export const resetSandbox = (changeSetId: string) =>
  request<SandboxResetResult>(changeSetId, '/$reset', 'POST');
export const copySandboxSeeds = (
  changeSetId: string,
  fromServiceChangeSetId: string,
) =>
  request<{ status: string; copied: unknown[] }>(
    changeSetId,
    '/$seed',
    'POST',
    { fromServiceChangeSetId },
  );
