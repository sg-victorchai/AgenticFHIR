import { getAuthenticatedHeaders } from './auth/oidc';

export type WorkflowObject = Record<string, unknown>;

async function request(
  changeSetId: string,
  workflowId: string,
  method: 'GET' | 'PUT',
  body?: WorkflowObject,
): Promise<WorkflowObject> {
  if (!changeSetId?.trim())
    throw new Error('A service change set is required.');
  if (!workflowId?.trim()) throw new Error('A workflow ID is required.');
  const headers = await getAuthenticatedHeaders({
    'X-Tenant-ID': import.meta.env.VITE_TENANT_ID || 'default',
    'X-Sandbox-ID': changeSetId,
    ...(body ? { 'Content-Type': 'application/fhir+json' } : {}),
  });
  const base = (import.meta.env.VITE_AGENT_API_BASE_URL || '').replace(
    /\/+$/,
    '',
  );
  const response = await fetch(
    `${base}/fhir/r5/WorkflowDefinition/${encodeURIComponent(workflowId)}`,
    {
      method,
      headers,
      credentials: 'include',
      signal: AbortSignal.timeout(30000),
      ...(body ? { body: JSON.stringify(body) } : {}),
    },
  );
  const text = await response.text();
  let payload: unknown;
  try {
    payload = text ? JSON.parse(text) : undefined;
  } catch {
    payload = undefined;
  }
  if (!response.ok) {
    const data = payload as
      | {
          issue?: Array<{ diagnostics?: string; details?: { text?: string } }>;
          message?: string;
          error?: string;
        }
      | undefined;
    throw new Error(
      data?.issue
        ?.map((issue) => issue.diagnostics || issue.details?.text)
        .filter(Boolean)
        .join('; ') ||
        data?.message ||
        data?.error ||
        text ||
        `Request failed (${response.status})`,
    );
  }
  if (method === 'PUT') return (payload || {}) as WorkflowObject;
  if (
    !payload ||
    typeof payload !== 'object' ||
    Array.isArray(payload) ||
    (payload as WorkflowObject).resourceType !== 'WorkflowDefinition' ||
    (payload as WorkflowObject).id !== workflowId
  ) {
    throw new Error(
      'The server did not return the requested WorkflowDefinition.',
    );
  }
  return payload as WorkflowObject;
}

export const readWorkflowDefinition = (
  changeSetId: string,
  workflowId: string,
) => request(changeSetId, workflowId, 'GET');

export const saveWorkflowDefinition = (
  changeSetId: string,
  workflowId: string,
  canEdit: boolean,
  workflow: WorkflowObject,
) => {
  if (!canEdit) throw new Error('Editing this workflow is not permitted.');
  if (
    workflow.resourceType !== 'WorkflowDefinition' ||
    workflow.id !== workflowId
  )
    throw new Error('Workflow ID does not match the requested resource.');
  return request(changeSetId, workflowId, 'PUT', workflow);
};
