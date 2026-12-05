import { getAuthenticatedHeaders } from './auth/oidc';

export interface EmailTemplateContent {
  subject: string;
  bodyText?: string | null;
  bodyHtml?: string | null;
}

export interface EmailTemplate extends EmailTemplateContent {
  templateId: string;
  tenantId: string;
  platform: boolean;
  createdAt?: string | null;
  changeStatus?: string | null;
}

export interface EmailTemplateProblem {
  path?: string | null;
  message: string;
}

export interface EmailTemplatePreview {
  subject: string;
  text?: string;
  html?: string;
  variables: Record<string, unknown>;
}

export class EmailTemplateError extends Error {
  constructor(
    message: string,
    public status: number,
    public problems: EmailTemplateProblem[] = [],
  ) {
    super(message);
  }
}

async function request<Result>(
  changeSetId: string,
  path: string,
  init: RequestInit = {},
  root = '/api/admin/email-templates',
): Promise<Result> {
  if (!changeSetId?.trim())
    throw new Error('A service change set is required.');
  const base = (import.meta.env.VITE_AGENT_API_BASE_URL || '').replace(
    /\/+$/,
    '',
  );
  const headers = await getAuthenticatedHeaders({
    'X-Tenant-ID': import.meta.env.VITE_TENANT_ID || 'default',
    'X-Sandbox-ID': changeSetId,
    ...(init.body ? { 'Content-Type': 'application/json' } : {}),
  });
  const response = await fetch(`${base}${root}${path}`, {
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
  if (!response.ok) {
    const problems: EmailTemplateProblem[] = Array.isArray(payload?.problems)
      ? payload.problems.map((problem: any) =>
          typeof problem === 'string' ? { message: problem } : problem,
        )
      : [];
    throw new EmailTemplateError(
      payload?.detail ||
        payload?.message ||
        payload?.error ||
        payload?.issue?.[0]?.diagnostics ||
        `Request failed (${response.status})`,
      response.status,
      problems,
    );
  }
  return payload as Result;
}

export const listEmailTemplates = (changeSetId: string) =>
  request<EmailTemplate[]>(changeSetId, '');

export const getEmailTemplateExample = (
  changeSetId: string,
  resourceType: string,
) =>
  request<{ example: Record<string, unknown> }>(
    changeSetId,
    `/${encodeURIComponent(resourceType)}/$example`,
    {},
    '/api/admin/data-assets',
  );

export const saveEmailTemplate = (
  changeSetId: string,
  templateId: string,
  content: EmailTemplateContent,
) =>
  request<EmailTemplate>(changeSetId, `/${encodeURIComponent(templateId)}`, {
    method: 'PUT',
    body: JSON.stringify(content),
  });

export const deleteEmailTemplate = (changeSetId: string, templateId: string) =>
  request<void>(changeSetId, `/${encodeURIComponent(templateId)}`, {
    method: 'DELETE',
  });

export const validateEmailTemplate = (
  changeSetId: string,
  templateId: string,
  content: EmailTemplateContent,
) =>
  request<{ valid: boolean; problems: EmailTemplateProblem[] }>(
    changeSetId,
    '/$validate',
    { method: 'POST', body: JSON.stringify({ templateId, ...content }) },
  );

export type EmailPreviewSample =
  | { resource: Record<string, unknown> }
  | { resourceType: string; resourceId: string };

export const previewEmailTemplate = (
  changeSetId: string,
  content: EmailTemplateContent,
  sample: EmailPreviewSample,
) =>
  request<EmailTemplatePreview>(changeSetId, '/$preview', {
    method: 'POST',
    body: JSON.stringify({ ...content, ...sample }),
  });
