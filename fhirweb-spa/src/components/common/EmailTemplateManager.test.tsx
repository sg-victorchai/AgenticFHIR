import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import EmailTemplateManager from './EmailTemplateManager';
import {
  deleteEmailTemplate,
  listEmailTemplates,
  previewEmailTemplate,
  saveEmailTemplate,
  validateEmailTemplate,
} from '../../services/emailTemplateService';

vi.mock('../../services/auth/oidc', () => ({
  getAuthenticatedHeaders: vi.fn(async (headers) => ({
    ...headers,
    Authorization: 'Bearer test-token',
  })),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('email template service', () => {
  it('sends authenticated sandbox requests with the expected methods and payloads', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response('{}'),
    );
    vi.stubGlobal('fetch', fetchMock);
    const content = {
      subject: 'Hello',
      bodyText: 'Text',
      bodyHtml: '<p>Hello</p>',
    };
    await listEmailTemplates('set-1');
    await saveEmailTemplate('set-1', 'a/b', content);
    await validateEmailTemplate('set-1', 'a/b', content);
    await previewEmailTemplate('set-1', content, {
      resource: { resourceType: 'Patient' },
    });
    await deleteEmailTemplate('set-1', 'a/b');
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
      expect.stringMatching(/\/email-templates$/),
      expect.stringMatching(/\/email-templates\/a%2Fb$/),
      expect.stringMatching(/\/email-templates\/\$validate$/),
      expect.stringMatching(/\/email-templates\/\$preview$/),
      expect.stringMatching(/\/email-templates\/a%2Fb$/),
    ]);
    for (const [, init] of fetchMock.mock.calls) {
      expect(init?.headers).toMatchObject({
        'X-Sandbox-ID': 'set-1',
        'X-Tenant-ID': expect.any(String),
        Authorization: 'Bearer test-token',
      });
      expect(init?.credentials).toBe('include');
    }
    expect(fetchMock.mock.calls.map(([, init]) => init?.method)).toEqual([
      undefined,
      'PUT',
      'POST',
      'POST',
      'DELETE',
    ]);
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual(
      content,
    );
    expect(JSON.parse(String(fetchMock.mock.calls[2][1]?.body))).toEqual({
      templateId: 'a/b',
      ...content,
    });
    expect(JSON.parse(String(fetchMock.mock.calls[3][1]?.body))).toEqual({
      ...content,
      resource: { resourceType: 'Patient' },
    });
  });

  it('rejects missing sandbox IDs before fetching and preserves backend problems', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            detail: 'Invalid template',
            problems: [{ path: 'subject', message: 'Bad placeholder' }],
          }),
          { status: 422 },
        ),
    );
    vi.stubGlobal('fetch', fetchMock);
    await expect(saveEmailTemplate('  ', 'a', { subject: '' })).rejects.toThrow(
      'service change set',
    );
    await expect(deleteEmailTemplate('', 'a')).rejects.toThrow(
      'service change set',
    );
    expect(fetchMock).not.toHaveBeenCalled();
    await expect(
      saveEmailTemplate('set-1', 'a', { subject: '' }),
    ).rejects.toMatchObject({
      message: 'Invalid template',
      status: 422,
      problems: [{ path: 'subject', message: 'Bad placeholder' }],
    });
  });
});

describe('email template manager', () => {
  const templates = [
    {
      templateId: 'platform',
      subject: 'Platform subject',
      bodyText: 'Platform text',
      tenantId: 'default',
      platform: true,
    },
    {
      templateId: 'tenant',
      subject: 'Tenant subject',
      bodyText: 'Tenant text',
      tenantId: 'hospital',
      platform: false,
      changeStatus: 'NEW',
    },
  ];

  it('shows set templates and pending deletions, with other templates read-only in a reference view', async () => {
    vi.stubEnv('VITE_TENANT_ID', 'hospital');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(templates))),
    );
    render(
      <EmailTemplateManager
        changeSetId="draft"
        canEdit
        allowPlatformOverride
        items={[
          {
            type: 'EMAIL_TEMPLATE',
            key: 'tenant',
            action: 'UPDATE',
            appliesToWhenLive: 'TENANT',
          },
          {
            type: 'EMAIL_TEMPLATE',
            key: 'deleted',
            action: 'DELETE',
            appliesToWhenLive: 'TENANT',
          },
          {
            type: 'EMAIL_TEMPLATE',
            key: 'missing',
            action: 'CREATE',
            appliesToWhenLive: 'TENANT',
          },
        ]}
      />,
    );
    expect(await screen.findByText('Tenant subject')).toBeInTheDocument();
    expect(screen.queryByText('Platform subject')).toBeNull();
    expect(screen.getByText('deleted').closest('tr')).toHaveTextContent(
      'Pending deletion',
    );
    expect(screen.getByText('missing').closest('tr')).toHaveTextContent(
      'details unavailable',
    );
    fireEvent.click(
      screen.getByLabelText('Show other available templates (read-only)'),
    );
    expect(screen.getByText('Platform subject')).toBeInTheDocument();
    expect(screen.queryByText('Tenant subject')).toBeNull();
    expect(
      screen.getByRole('button', { name: 'View platform' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Override platform' }),
    ).toBeNull();
  });

  it('updates membership on refresh and keeps unrelated tenant templates read-only', async () => {
    vi.stubEnv('VITE_TENANT_ID', 'hospital');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(templates))),
    );
    const { rerender } = render(
      <EmailTemplateManager changeSetId="draft" canEdit items={[]} />,
    );
    expect(
      await screen.findByText('No templates found in this onboarding set.'),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByLabelText('Show other available templates (read-only)'),
    );
    expect(
      screen.getByRole('button', { name: 'View tenant' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete tenant' })).toBeNull();
    fireEvent.click(
      screen.getByLabelText('Show other available templates (read-only)'),
    );
    rerender(
      <EmailTemplateManager
        changeSetId="draft"
        canEdit
        items={[
          {
            type: 'EMAIL_TEMPLATE',
            key: 'tenant',
            action: 'CREATE',
            appliesToWhenLive: 'TENANT',
          },
        ]}
      />,
    );
    expect(screen.getByText('Tenant subject')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Edit tenant' }),
    ).toBeInTheDocument();
  });

  it('keeps platform templates read-only and requires confirmation for tenant deletion', async () => {
    vi.stubEnv('VITE_TENANT_ID', 'hospital');
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit) =>
        init?.method === 'DELETE'
          ? new Response(null, { status: 204 })
          : new Response(JSON.stringify(templates)),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(<EmailTemplateManager changeSetId="draft" canEdit />);
    expect(await screen.findByText('Platform subject')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Override platform' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Delete platform' }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'View platform' }));
    expect(screen.getByLabelText('Subject')).toHaveAttribute('readonly');
    expect(
      screen.queryByRole('button', { name: 'Save to change set' }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete tenant' }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Confirm delete',
      }),
    );
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/tenant'),
        expect.objectContaining({
          method: 'DELETE',
          headers: expect.objectContaining({ 'X-Sandbox-ID': 'draft' }),
        }),
      ),
    );
  });

  it('enforces read-only permissions and missing sandbox', async () => {
    vi.stubEnv('VITE_TENANT_ID', 'hospital');
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify(templates)),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { rerender } = render(
      <EmailTemplateManager
        changeSetId="draft"
        canEdit={false}
        allowPlatformOverride
      />,
    );
    expect(await screen.findByText('Tenant subject')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: /New template|Edit|Delete|Override/,
      }),
    ).not.toBeInTheDocument();
    rerender(
      <EmailTemplateManager changeSetId="" canEdit allowPlatformOverride />,
    );
    expect(
      screen.getByText('A service change set is required.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'New template' }),
    ).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('allows explicit tenant overrides and safely displays server preview and validation problems', async () => {
    vi.stubEnv('VITE_TENANT_ID', 'hospital');
    const fetchMock = vi.fn(
      async (url: RequestInfo | URL, init?: RequestInit) => {
        if (String(url).endsWith('/$validate'))
          return new Response(
            JSON.stringify({
              valid: false,
              problems: [{ path: 'subject', message: 'Bad placeholder' }],
            }),
          );
        if (String(url).endsWith('/$preview'))
          return new Response(
            JSON.stringify({
              subject: 'Rendered',
              html: '<img src=x onerror=alert(1)>',
              variables: { resourceId: '123' },
            }),
          );
        if (init?.method === 'PUT') return new Response('{}');
        return new Response(JSON.stringify(templates));
      },
    );
    vi.stubGlobal('fetch', fetchMock);
    render(
      <EmailTemplateManager
        changeSetId="draft"
        canEdit
        allowPlatformOverride
      />,
    );
    fireEvent.click(
      await screen.findByRole('button', { name: 'Override platform' }),
    );
    expect(screen.getByLabelText('Template ID')).toHaveAttribute('readonly');
    fireEvent.click(screen.getByRole('button', { name: 'Validate' }));
    expect(
      await screen.findByText('subject: Bad placeholder'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Preview template' }));
    expect(
      await screen.findByText('<img src=x onerror=alert(1)>'),
    ).toBeInTheDocument();
    expect(document.querySelector('img')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Save to change set' }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/platform'),
        expect.objectContaining({
          method: 'PUT',
          headers: expect.objectContaining({ 'X-Sandbox-ID': 'draft' }),
        }),
      ),
    );
  });

  it('does not allow platform writes in the default tenant even when overrides are enabled', async () => {
    vi.stubEnv('VITE_TENANT_ID', 'default');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(templates))),
    );
    render(
      <EmailTemplateManager
        changeSetId="draft"
        canEdit
        allowPlatformOverride
      />,
    );
    expect(await screen.findByText('Platform subject')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'New template' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Override platform' }),
    ).not.toBeInTheDocument();
  });

  it('prevents creation when the template list cannot be loaded', async () => {
    vi.stubEnv('VITE_TENANT_ID', 'hospital');
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ detail: 'Sandbox unavailable' }), {
            status: 403,
          }),
      ),
    );
    render(<EmailTemplateManager changeSetId="draft" canEdit />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Sandbox unavailable',
    );
    expect(
      screen.queryByRole('button', { name: 'New template' }),
    ).not.toBeInTheDocument();
  });

  it('previews an edited template against a stored sandbox resource', async () => {
    vi.stubEnv('VITE_TENANT_ID', 'hospital');
    const fetchMock = vi.fn(
      async (url: RequestInfo | URL, _init?: RequestInit) =>
        String(url).endsWith('/$preview')
          ? new Response(JSON.stringify({ subject: 'Rendered', variables: {} }))
          : new Response(JSON.stringify(templates)),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(<EmailTemplateManager changeSetId="draft" canEdit />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit tenant' }));
    fireEvent.change(screen.getByLabelText('Subject'), {
      target: { value: 'Updated' },
    });
    fireEvent.change(screen.getByLabelText('Sample source'), {
      target: { value: 'stored' },
    });
    fireEvent.change(screen.getByLabelText('Resource type'), {
      target: { value: 'Patient' },
    });
    fireEvent.change(screen.getByLabelText('Resource ID'), {
      target: { value: '123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Preview template' }));
    expect(await screen.findByText('Rendered')).toBeInTheDocument();
    const previewCall = fetchMock.mock.calls.find(([url]) =>
      String(url).endsWith('/$preview'),
    );
    expect(
      JSON.parse(String((previewCall?.[1] as RequestInit | undefined)?.body)),
    ).toEqual({
      subject: 'Updated',
      bodyText: 'Tenant text',
      bodyHtml: '',
      resourceType: 'Patient',
      resourceId: '123',
    });
  });

  it('fetches a sandbox example and sends it to the preview endpoint', async () => {
    vi.stubEnv('VITE_TENANT_ID', 'hospital');
    const fetchMock = vi.fn(
      async (url: RequestInfo | URL, _init?: RequestInit) => {
        if (String(url).endsWith('/Patient/$example'))
          return new Response(
            JSON.stringify({
              example: { resourceType: 'Patient', id: 'example' },
            }),
          );
        if (String(url).endsWith('/$preview'))
          return new Response(
            JSON.stringify({ subject: 'Example preview', variables: {} }),
          );
        return new Response(JSON.stringify(templates));
      },
    );
    vi.stubGlobal('fetch', fetchMock);
    render(<EmailTemplateManager changeSetId="draft" canEdit />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit tenant' }));
    fireEvent.change(screen.getByLabelText('Sample source'), {
      target: { value: 'example' },
    });
    fireEvent.change(screen.getByLabelText('Resource type'), {
      target: { value: 'Patient' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Preview template' }));
    expect(await screen.findByText('Example preview')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/admin/data-assets/Patient/$example'),
      expect.objectContaining({
        headers: expect.objectContaining({
          'X-Sandbox-ID': 'draft',
          Authorization: 'Bearer test-token',
        }),
      }),
    );
    const previewCall = fetchMock.mock.calls.find(([url]) =>
      String(url).endsWith('/$preview'),
    );
    expect(JSON.parse(String(previewCall?.[1]?.body))).toMatchObject({
      resource: { resourceType: 'Patient', id: 'example' },
    });
  });
});
