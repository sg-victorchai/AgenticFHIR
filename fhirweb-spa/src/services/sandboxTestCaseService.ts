import { getAuthenticatedHeaders } from './auth/oidc';
import { assertNoExecutableMarkup } from '../utils/jsonSafety';

export interface SandboxTestCase {
  testId: string;
  [key: string]: unknown;
}

export interface SandboxTestCopyResult {
  copied: unknown;
  skipped?: unknown;
}

async function request<Result>(
  changeSetId: string,
  suffix: string,
  method: 'GET' | 'PUT' | 'DELETE' | 'POST',
  body?: unknown,
): Promise<Result> {
  if (!changeSetId.trim()) throw new Error('A service change set is required.');
  const base = (import.meta.env.VITE_AGENT_API_BASE_URL || '').replace(
    /\/+$/,
    '',
  );
  const headers = await getAuthenticatedHeaders({
    'X-Tenant-ID': import.meta.env.VITE_TENANT_ID || 'default',
    ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
  });
  const response = await fetch(
    `${base}/api/admin/service-change-sets/${encodeURIComponent(changeSetId)}/tests${suffix}`,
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
    const message =
      payload?.message ||
      payload?.error ||
      payload?.issue?.[0]?.diagnostics ||
      `Request failed (${response.status})`;
    const problems = Array.isArray(payload?.problems)
      ? payload.problems
          .map((problem: unknown) =>
            typeof problem === 'string' ? problem : JSON.stringify(problem),
          )
          .join('\n')
      : '';
    throw new Error(problems ? `${message}\n${problems}` : String(message));
  }
  return payload as Result;
}

function testPath(testId: string) {
  if (!testId.trim()) throw new Error('A test ID is required.');
  return `/${encodeURIComponent(testId)}`;
}

export const listSandboxTestCases = (changeSetId: string) =>
  request<SandboxTestCase[]>(changeSetId, '', 'GET');
export const getSandboxTestCase = (changeSetId: string, testId: string) =>
  request<SandboxTestCase>(changeSetId, testPath(testId), 'GET');
export const updateSandboxTestCase = (
  changeSetId: string,
  testId: string,
  test: SandboxTestCase,
) => {
  if (test.testId !== testId)
    throw new Error('Test ID must match the selected test.');
  assertNoExecutableMarkup(test);
  return request<SandboxTestCase>(changeSetId, testPath(testId), 'PUT', test);
};
export const deleteSandboxTestCase = (changeSetId: string, testId: string) =>
  request<void>(changeSetId, testPath(testId), 'DELETE');
export const copySandboxTestCases = (
  changeSetId: string,
  fromServiceChangeSetId: string,
  resourceType?: string,
) => {
  if (!fromServiceChangeSetId.trim())
    throw new Error('A source service change set is required.');
  return request<SandboxTestCopyResult>(changeSetId, '/$copy', 'POST', {
    fromServiceChangeSetId: fromServiceChangeSetId.trim(),
    ...(resourceType?.trim() ? { resourceType: resourceType.trim() } : {}),
  });
};
