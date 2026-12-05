import { getAuthenticatedHeaders } from './auth/oidc';
import { OnboardingStage } from './configuredAssetsService';
import { assertNoExecutableMarkup } from '../utils/jsonSafety';

export interface ChangeSetItem {
  type: string;
  key: string;
  action: string;
  appliesToWhenLive: string;
  changedAt?: string | null;
  previousContent?: unknown;
  proposedContent?: unknown;
  promotedContent?: unknown;
}

export interface ReviewRound {
  roundNumber: number;
  reviewer: string;
  reviewedAt: string;
  note: string;
  items?: string[];
  elementRef?: string;
  resolved: boolean;
}

export interface ServiceChangeSet {
  serviceChangeSetId: string;
  title: string;
  sessionId?: string | null;
  status: string;
  createdBy: string;
  createdAt?: string | null;
  updatedAt?: string | null;
  updatedBy?: string | null;
  lastUpdatedBy?: string | null;
  tenantId: string;
  needsReview: boolean;
  itemCount?: number;
  items?: ChangeSetItem[];
  stages?: OnboardingStage[];
  permissions: {
    canEdit?: boolean;
    canPromote?: boolean;
    canSubmit?: boolean;
    canApprove?: boolean;
    canReject?: boolean;
    canRetract?: boolean;
    canDiscard?: boolean;
  };
  validationReport?: unknown;
  impact?: unknown;
  storageImpact?: unknown;
  mappingImpact?: unknown;
  ddlImpact?: unknown;
  reviewNote?: string | null;
  reviewRounds?: ReviewRound[] | null;
}

export class ChangeSetError extends Error {
  constructor(
    message: string,
    public status: number,
    public problems: Array<{
      item?: string;
      path?: string;
      message: string;
    }> = [],
  ) {
    super(message);
  }
}

async function call<Result>(
  path: string,
  init: RequestInit = {},
): Promise<{ data: Result; etag: string | null }> {
  const base = (import.meta.env.VITE_AGENT_API_BASE_URL || '').replace(
    /\/+$/,
    '',
  );
  const headers = await getAuthenticatedHeaders({
    'X-Tenant-ID': import.meta.env.VITE_TENANT_ID || 'default',
    ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    ...(init.headers as Record<string, string> | undefined),
  });
  const response = await fetch(`${base}/api/admin/service-change-sets${path}`, {
    ...init,
    headers,
    credentials: 'include',
    signal: init.signal || AbortSignal.timeout(30000),
  });
  const text = await response.text();
  let payload: any = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = { message: text };
  }
  if (!response.ok)
    throw new ChangeSetError(
      payload?.message ||
        payload?.issue?.[0]?.diagnostics ||
        `Request failed (${response.status})`,
      response.status,
      payload?.problems || [],
    );
  return { data: payload as Result, etag: response.headers.get('ETag') };
}

export const listServiceChangeSets = (status?: string) =>
  call<ServiceChangeSet[]>(
    status ? `?${new URLSearchParams({ status })}` : '',
  ).then((result) => result.data);
export const createServiceChangeSet = (title: string) =>
  call<ServiceChangeSet>('', {
    method: 'POST',
    body: JSON.stringify({ title }),
  });
export const markChangeSetStage = (
  id: string,
  stage: number,
  status: 'DONE' | 'SKIPPED' | 'IN_PROGRESS',
  summary?: string,
) =>
  call<OnboardingStage>(`/${encodeURIComponent(id)}/stages/${stage}`, {
    method: 'PUT',
    body: JSON.stringify({ status, ...(summary ? { summary } : {}) }),
  }).then((result) => result.data);
export const getServiceChangeSet = (id: string) =>
  call<ServiceChangeSet>(`/${encodeURIComponent(id)}`);
export const removeChangeSetItem = (
  id: string,
  type: string,
  key: string,
  etag: string,
) =>
  call<ServiceChangeSet>(
    `/${encodeURIComponent(id)}/items/${encodeURIComponent(type)}?${new URLSearchParams({ key })}`,
    {
      method: 'DELETE',
      headers: { 'If-Match': etag },
    },
  );
export const setChangeSetItemScope = (
  id: string,
  type: string,
  key: string,
  etag: string,
  appliesTo: 'TENANT' | 'ALL_TENANTS',
) =>
  call<ServiceChangeSet>(
    `/${encodeURIComponent(id)}/items/${encodeURIComponent(type)}?${new URLSearchParams({ key })}`,
    {
      method: 'PUT',
      headers: { 'If-Match': etag },
      body: JSON.stringify({ appliesTo }),
    },
  );
export const validateServiceChangeSet = (id: string) =>
  call<{
    valid: boolean;
    problems: Array<{ item?: string; path?: string; message: string }>;
  }>(`/${encodeURIComponent(id)}/$validate`, { method: 'POST' });
export const changeSetAction = (
  id: string,
  action: 'promote' | 'submit' | 'approve' | 'reject' | 'retract' | 'discard',
  etag: string,
  body?: { note: string; items?: string[]; elementRef?: string },
) =>
  call<ServiceChangeSet>(`/${encodeURIComponent(id)}/$${action}`, {
    method: 'POST',
    headers: { 'If-Match': etag },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

export interface SandboxTestCase {
  testId: string;
  description?: string;
  request: { method: string; path: string; body?: unknown };
  expect: {
    status?: number;
    diagnosticsContains?: string;
    fields?: Record<string, unknown>;
    captures?: Array<{
      channel: string;
      target?: string;
      outcome?: string;
      source?: string;
    }>;
  };
  lastResult?: string | null;
  lastRunId?: string | null;
  lastRunAt?: string | null;
  lastDetail?: { status?: number; failures?: unknown[] } | null;
}

export const listSandboxSeeds = (id: string) =>
  call<
    Array<{
      runId: string;
      label?: string;
      replay?: boolean;
      loaded?: Record<string, number>;
    }>
  >(`/${encodeURIComponent(id)}/sandbox/seeds`).then((result) => result.data);
export const seedSandbox = (
  id: string,
  body: {
    bundle?: unknown;
    resources?: unknown[];
    ndjson?: string;
  },
) => {
  assertNoExecutableMarkup(body);
  return call<unknown>(`/${encodeURIComponent(id)}/sandbox/$seed`, {
    method: 'POST',
    body: JSON.stringify(body),
  }).then((result) => result.data);
};
export const listSandboxTests = (id: string) =>
  call<SandboxTestCase[]>(`/${encodeURIComponent(id)}/tests`).then(
    (result) => result.data,
  );
export const createSandboxTest = (id: string, test: SandboxTestCase) => {
  assertNoExecutableMarkup(test);
  return call<SandboxTestCase>(`/${encodeURIComponent(id)}/tests`, {
    method: 'POST',
    body: JSON.stringify(test),
  }).then((result) => result.data);
};
export const runSandboxTests = (id: string, reset = true, testIds?: string[]) =>
  call<{
    results: Array<{
      testId: string;
      result: string;
      status?: number;
      runId?: string;
      failures?: unknown[];
      steps?: unknown;
    }>;
    passed: number;
    failed: number;
    errors: number;
  }>(`/${encodeURIComponent(id)}/$run-tests`, {
    method: 'POST',
    body: JSON.stringify({
      reset,
      ...(testIds?.length ? { testIds } : {}),
    }),
  }).then((result) => result.data);

export const getSandboxRun = (id: string, runId: string) =>
  call<Record<string, unknown>>(
    `/${encodeURIComponent(id)}/sandbox/runs/${encodeURIComponent(runId)}`,
  ).then((result) => result.data);
export const listSandboxCaptures = (id: string) =>
  call<
    Array<{
      id: string | number;
      runId?: string;
      channel?: string;
      target?: string;
      outcome?: string;
      reason?: string;
      payload?: unknown;
    }>
  >(`/${encodeURIComponent(id)}/captures`).then((result) => result.data);
