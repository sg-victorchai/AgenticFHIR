import { getAuthenticatedHeaders } from './auth/oidc';

export interface DataSourceDraftProblem {
  path?: string;
  message: string;
}

export class DataSourceDraftError extends Error {
  constructor(
    message: string,
    public status: number,
    public problems: DataSourceDraftProblem[],
  ) {
    super(message);
  }
}

async function writeDraft(
  changeSetId: string,
  path: string,
  method: 'PUT' | 'POST' | 'DELETE',
  body?: unknown,
): Promise<void> {
  if (!changeSetId?.trim())
    throw new Error('A service change set is required.');
  const base = (import.meta.env.VITE_AGENT_API_BASE_URL || '').replace(
    /\/+$/,
    '',
  );
  const headers = await getAuthenticatedHeaders({
    'X-Tenant-ID': import.meta.env.VITE_TENANT_ID || 'default',
    'X-Sandbox-ID': changeSetId,
    ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
  });
  const response = await fetch(`${base}${path}`, {
    method,
    headers,
    credentials: 'include',
    signal: AbortSignal.timeout(30000),
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  if (response.ok) return;

  const text = await response.text();
  let payload: any;
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { message: text };
  }
  const problems: DataSourceDraftProblem[] = Array.isArray(payload?.problems)
    ? payload.problems.map((problem: any) =>
        typeof problem === 'string'
          ? { message: problem }
          : {
              path: problem.path,
              message: problem.message || JSON.stringify(problem),
            },
      )
    : Array.isArray(payload?.issue)
      ? payload.issue.map((issue: any) => ({
          path: issue.expression?.join(', '),
          message:
            issue.diagnostics || issue.details?.text || JSON.stringify(issue),
        }))
      : [];
  throw new DataSourceDraftError(
    payload?.detail ||
      payload?.message ||
      payload?.error ||
      `Request failed (${response.status})`,
    response.status,
    problems,
  );
}

export const removeTenantDataSource = (
  resourceType: string,
  changeSetId: string,
) =>
  writeDraft(
    changeSetId,
    `/api/admin/data-assets/${encodeURIComponent(resourceType)}/data-source?appliesTo=TENANT`,
    'DELETE',
  );

export const saveSourceMapping = (
  resourceType: string,
  changeSetId: string,
  providerId: string,
  spec: string,
) =>
  writeDraft(
    changeSetId,
    `/api/admin/data-sources/${encodeURIComponent(providerId)}/mappings/${encodeURIComponent(resourceType)}`,
    'PUT',
    { spec },
  );

export const removeSourceMapping = (
  resourceType: string,
  changeSetId: string,
  providerId: string,
) =>
  writeDraft(
    changeSetId,
    `/api/admin/data-sources/${encodeURIComponent(providerId)}/mappings/${encodeURIComponent(resourceType)}`,
    'DELETE',
  );

export const saveDataSourceDdl = (
  resourceType: string,
  changeSetId: string,
  ddl: string,
) =>
  writeDraft(
    changeSetId,
    `/api/admin/data-assets/${encodeURIComponent(resourceType)}/data-source/$ddl`,
    'POST',
    { ddl },
  );
