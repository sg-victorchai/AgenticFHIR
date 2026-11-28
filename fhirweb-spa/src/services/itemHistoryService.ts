import { getAuthenticatedHeaders } from './auth/oidc';

export interface ItemHistoryEntry {
  serviceChangeSetId: string;
  origin: string;
  action: string;
  promotedBy: string;
  promotedAt: string;
  reviewedBy?: string | null;
  previousContent?: unknown;
  promotedContent?: unknown;
}

async function request<Result>(
  path: string,
  method: 'GET' | 'POST',
): Promise<Result> {
  const base = (import.meta.env.VITE_AGENT_API_BASE_URL || '').replace(
    /\/+$/,
    '',
  );
  const headers = await getAuthenticatedHeaders({
    'X-Tenant-ID': import.meta.env.VITE_TENANT_ID || 'default',
  });
  const response = await fetch(`${base}/api/admin/service-change-sets${path}`, {
    method,
    headers,
    credentials: 'include',
    signal: AbortSignal.timeout(30000),
  });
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
        payload?.issue?.[0]?.diagnostics ||
        `Request failed (${response.status})`,
    );
  }
  return payload as Result;
}

export function getItemHistory(
  itemType: string,
  itemKey: string,
): Promise<ItemHistoryEntry[]> {
  return request(`?${new URLSearchParams({ itemType, itemKey })}`, 'GET');
}

export function revertServiceChangeSet(
  id: string,
): Promise<{ serviceChangeSetId: string }> {
  return request(`/${encodeURIComponent(id)}/$revert`, 'POST');
}
