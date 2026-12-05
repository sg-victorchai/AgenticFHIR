import { getAuthenticatedHeaders } from './auth/oidc';

export type DraftAssetVersion = 'R5' | 'R4B';
export type DraftAssetInteraction =
  | 'read'
  | 'create'
  | 'update'
  | 'search'
  | 'delete'
  | 'history';

export interface DraftAssetInput {
  resourceType: string;
  enabled: boolean;
  fhirVersions: DraftAssetVersion[];
  interactions: Record<DraftAssetInteraction, boolean>;
}

export interface DraftAssetProblem {
  path?: string | null;
  message: string;
}

export class DraftAssetError extends Error {
  constructor(
    message: string,
    public status: number,
    public problems: DraftAssetProblem[] = [],
  ) {
    super(message);
  }
}

export async function createDraftAsset(
  changeSetId: string,
  input: DraftAssetInput,
): Promise<void> {
  if (!changeSetId?.trim()) throw new Error('An onboarding set is required.');

  const base = (import.meta.env.VITE_AGENT_API_BASE_URL || '').replace(
    /\/+$/,
    '',
  );
  const headers = await getAuthenticatedHeaders({
    'X-Tenant-ID': import.meta.env.VITE_TENANT_ID || 'default',
    'X-Sandbox-ID': changeSetId.trim(),
    'Content-Type': 'application/json',
  });
  const response = await fetch(`${base}/api/admin/data-assets`, {
    method: 'POST',
    headers,
    credentials: 'include',
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
    body: JSON.stringify(input),
  });
  if (response.ok) return;

  const text = await response.text();
  let payload: any = {};
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { message: text };
  }
  const problems: DraftAssetProblem[] = Array.isArray(payload?.problems)
    ? payload.problems.flatMap((problem: unknown) => {
        if (typeof problem === 'string') return [{ message: problem }];
        if (
          problem &&
          typeof problem === 'object' &&
          'message' in problem &&
          typeof problem.message === 'string'
        ) {
          const path =
            'path' in problem && typeof problem.path === 'string'
              ? problem.path
              : undefined;
          return [{ path, message: problem.message }];
        }
        return [];
      })
    : [];
  const outcome = Array.isArray(payload?.issue)
    ? payload.issue
        .map((issue: any) => issue.diagnostics || issue.details?.text)
        .filter(Boolean)
        .join('; ')
    : '';
  throw new DraftAssetError(
    payload?.detail ||
      payload?.message ||
      payload?.error ||
      outcome ||
      `Request failed (${response.status}).`,
    response.status,
    problems,
  );
}
