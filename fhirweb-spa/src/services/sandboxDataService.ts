import { getAuthenticatedHeaders } from './auth/oidc';

export interface SandboxChange {
  runId?: string;
  action?: string;
  versionId?: string;
  at?: string;
}

export interface SandboxResourceInfo {
  id: string;
  versionId?: string;
  lastUpdated?: string;
  origin?: string;
  lastChange?: SandboxChange;
}

export interface SandboxInventory {
  serviceChangeSetId: string;
  sandboxTenantId: string;
  status: string;
  live?: boolean;
  totalResources: number;
  resourceTypes: Array<{
    resourceType: string;
    count: number;
    truncated: boolean;
    resources: SandboxResourceInfo[];
  }>;
}

export interface SandboxMetadata {
  origin?: string;
  lastChange?: SandboxChange;
  versionId?: string;
  action?: string;
  runId?: string;
  runKind?: string;
}

export interface SandboxBundle {
  resourceType: 'Bundle';
  type: string;
  total?: number;
  entry?: Array<{
    resource?: Record<string, unknown>;
    sandbox?: SandboxMetadata;
  }>;
  _meta?: {
    page: number;
    pageSize: number;
    totalPages: number;
    hasNextPage: boolean;
  };
}

export interface SandboxResource {
  resource: Record<string, unknown>;
  sandbox?: SandboxMetadata;
}

export class SandboxDataError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function get<Result>(changeSetId: string, path = ''): Promise<Result> {
  const base = (import.meta.env.VITE_AGENT_API_BASE_URL || '').replace(
    /\/+$/,
    '',
  );
  const headers = await getAuthenticatedHeaders({
    'X-Tenant-ID': import.meta.env.VITE_TENANT_ID || 'default',
  });
  const response = await fetch(
    `${base}/api/admin/service-change-sets/${encodeURIComponent(changeSetId)}/sandbox/resources${path}`,
    {
      method: 'GET',
      headers,
      credentials: 'include',
      signal: AbortSignal.timeout(30000),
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
    throw new SandboxDataError(
      payload?.message ||
        payload?.issue?.[0]?.diagnostics ||
        `Request failed (${response.status})`,
      response.status,
    );
  }
  return payload as Result;
}

const resourcePath = (resourceType: string, id: string) =>
  `/${encodeURIComponent(resourceType)}/${encodeURIComponent(id)}`;

export const getSandboxInventory = (changeSetId: string) =>
  get<SandboxInventory>(changeSetId);
export const getSandboxResourcePage = (
  changeSetId: string,
  resourceType: string,
  page: number,
  size = 50,
) =>
  get<SandboxBundle>(
    changeSetId,
    `/${encodeURIComponent(resourceType)}?${new URLSearchParams({ page: String(page), size: String(size) })}`,
  );
export const getSandboxResource = (
  changeSetId: string,
  resourceType: string,
  id: string,
) => get<SandboxResource>(changeSetId, resourcePath(resourceType, id));
export const getSandboxResourceHistory = (
  changeSetId: string,
  resourceType: string,
  id: string,
) =>
  get<SandboxBundle>(changeSetId, `${resourcePath(resourceType, id)}/_history`);
