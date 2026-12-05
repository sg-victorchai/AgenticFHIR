import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SandboxDataBrowser from './SandboxDataBrowser';

vi.mock('../../services/auth/oidc', () => ({
  getAuthenticatedHeaders: vi.fn(async (headers: Record<string, string>) => ({
    ...headers,
    Authorization: 'Bearer test-token',
  })),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const inventory = {
  serviceChangeSetId: 'set/1',
  sandboxTenantId: 'eval-svc-1',
  status: 'DRAFT',
  live: true,
  totalResources: 2,
  resourceTypes: [
    {
      resourceType: 'Patient',
      count: 2,
      truncated: true,
      resources: [
        {
          id: 'one',
          origin: 'SEEDED',
          lastChange: { action: 'CREATE', runId: 'run-1' },
        },
      ],
    },
  ],
};

describe('SandboxDataBrowser', () => {
  it('explains copied workflow definitions and lists each record once', async () => {
    const workflowInventory = {
      ...inventory,
      totalResources: 1,
      resourceTypes: [
        {
          resourceType: 'WorkflowDefinition',
          count: 1,
          truncated: false,
          resources: [{ id: 'workflow-1', origin: 'COPIED' }],
        },
      ],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async (url: RequestInfo | URL) =>
          new Response(
            JSON.stringify(
              String(url).includes('?page=')
                ? {
                    resourceType: 'Bundle',
                    type: 'collection',
                    entry: [
                      {
                        resource: { id: 'workflow-1' },
                        sandbox: { origin: 'COPIED' },
                      },
                    ],
                    _meta: {
                      page: 0,
                      pageSize: 50,
                      totalPages: 1,
                      hasNextPage: false,
                    },
                  }
                : workflowInventory,
            ),
          ),
      ),
    );
    render(<SandboxDataBrowser changeSetId="draft" />);
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'WorkflowDefinition 1 record',
      }),
    );
    expect(
      await screen.findByText(
        /copied into the sandbox from an existing definition/,
      ),
    ).toBeVisible();
    expect(
      await screen.findAllByRole('button', { name: 'workflow-1' }),
    ).toHaveLength(1);
    expect(screen.getByText('COPIED')).toBeVisible();
  });
  it('browses authenticated pages and safely displays selected resource versions', async () => {
    const fetchMock = vi.fn(
      async (url: RequestInfo | URL, _init?: RequestInit) => {
        const path = String(url);
        if (path.endsWith('/_history'))
          return new Response(
            JSON.stringify({
              resourceType: 'Bundle',
              type: 'history',
              entry: [
                {
                  resource: { id: 'two/2', value: '<script>old</script>' },
                  sandbox: {
                    versionId: '1',
                    action: 'UPDATE',
                    runId: 'run-2',
                    runKind: 'TEST',
                  },
                },
              ],
            }),
          );
        if (path.includes('/Patient/two%2F2'))
          return new Response(
            JSON.stringify({
              resource: { id: 'two/2', value: '<script>current</script>' },
              sandbox: { origin: 'CREATED' },
            }),
          );
        if (path.includes('?page=1'))
          return new Response(
            JSON.stringify({
              resourceType: 'Bundle',
              type: 'collection',
              entry: [
                { resource: { id: 'two/2' }, sandbox: { origin: 'CREATED' } },
              ],
              _meta: {
                page: 1,
                pageSize: 50,
                totalPages: 2,
                hasNextPage: false,
              },
            }),
          );
        if (path.includes('?page=0'))
          return new Response(
            JSON.stringify({
              resourceType: 'Bundle',
              type: 'collection',
              entry: [
                {
                  resource: { id: 'one' },
                  sandbox: {
                    origin: 'SEEDED',
                    lastChange: { action: 'CREATE', runId: 'run-1' },
                  },
                },
              ],
              _meta: {
                page: 0,
                pageSize: 50,
                totalPages: 2,
                hasNextPage: true,
              },
            }),
          );
        return new Response(JSON.stringify(inventory));
      },
    );
    vi.stubGlobal('fetch', fetchMock);
    render(<SandboxDataBrowser changeSetId="set/1" />);

    expect(await screen.findByText('2 total resources')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Patient 2 records' }));
    expect(await screen.findByText('SEEDED')).toBeTruthy();
    expect(screen.getByText('CREATE · run-1')).toBeTruthy();
    expect(await screen.findByText('Page 1 of 2')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(await screen.findByRole('button', { name: 'two/2' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Sandbox record Patient/two/2',
    });
    expect(
      await within(dialog).findByText(/<script>current<\/script>/),
    ).toBeTruthy();
    fireEvent.click(
      await within(dialog).findByText(/Version 1.*UPDATE.*TEST.*run-2/),
    );
    expect(within(dialog).getByText(/<script>old<\/script>/)).toBeTruthy();
    expect(document.querySelector('script')).toBeNull();
    const urls = fetchMock.mock.calls.map(([url]) => String(url));
    expect(urls).toEqual(
      expect.arrayContaining([
        expect.stringContaining('/set%2F1/sandbox/resources'),
        expect.stringContaining(
          '/set%2F1/sandbox/resources/Patient?page=0&size=50',
        ),
        expect.stringContaining(
          '/set%2F1/sandbox/resources/Patient?page=1&size=50',
        ),
        expect.stringContaining('/set%2F1/sandbox/resources/Patient/two%2F2'),
        expect.stringContaining(
          '/set%2F1/sandbox/resources/Patient/two%2F2/_history',
        ),
      ]),
    );
    for (const [, options] of fetchMock.mock.calls)
      expect(options).toMatchObject({
        method: 'GET',
        credentials: 'include',
        headers: {
          'X-Tenant-ID': expect.any(String),
          Authorization: 'Bearer test-token',
        },
      });
  });

  it('keeps final inventory visible and explains 410 content responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL) =>
        String(url).includes('?page=')
          ? new Response('', { status: 410 })
          : new Response(
              JSON.stringify({ ...inventory, live: false, status: 'PROMOTED' }),
            ),
      ),
    );
    render(<SandboxDataBrowser changeSetId="closed-set" />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Patient 2 records' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Sandbox content was removed with the sandbox',
    );
    expect(screen.getByText(/final inventory/)).toBeTruthy();
    expect(screen.getByText(/SEEDED/)).toBeTruthy();
  });

  it('reports 410 for both a selected record and its history', async () => {
    const fetchMock = vi.fn(async (url: RequestInfo | URL) => {
      const path = String(url);
      if (path.includes('/Patient/one'))
        return new Response('', { status: 410 });
      if (path.includes('?page='))
        return new Response(
          JSON.stringify({
            resourceType: 'Bundle',
            type: 'collection',
            entry: [{ resource: { id: 'one' } }],
            _meta: { page: 0, pageSize: 50, totalPages: 0, hasNextPage: false },
          }),
        );
      return new Response(JSON.stringify({ ...inventory, live: false }));
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<SandboxDataBrowser changeSetId="closed-set" />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Patient 2 records' }),
    );
    fireEvent.click(await screen.findByRole('button', { name: 'one' }));
    const record = await screen.findByRole('dialog', {
      name: 'Sandbox record Patient/one',
    });
    await waitFor(() =>
      expect(within(record).getAllByRole('alert')).toHaveLength(2),
    );
    expect(within(record).getAllByRole('alert')[0]).toHaveTextContent(
      'Sandbox content was removed with the sandbox',
    );
    expect(within(record).getAllByRole('alert')[1]).toHaveTextContent(
      'Sandbox content was removed with the sandbox',
    );
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(
        '/closed-set/sandbox/resources/Patient/one/_history',
      ),
      expect.anything(),
    );
  });

  it('ignores a late response for a previously selected record', async () => {
    let resolveFirst!: (response: Response) => void;
    const firstResponse = new Promise<Response>((resolve) => {
      resolveFirst = resolve;
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL) => {
        const path = String(url);
        if (path.endsWith('/Patient/one')) return firstResponse;
        if (path.endsWith('/_history'))
          return new Response(
            JSON.stringify({
              resourceType: 'Bundle',
              type: 'history',
              entry: [],
            }),
          );
        if (path.endsWith('/Patient/two'))
          return new Response(
            JSON.stringify({ resource: { id: 'two', value: 'new selection' } }),
          );
        if (path.includes('?page='))
          return new Response(
            JSON.stringify({
              resourceType: 'Bundle',
              type: 'collection',
              entry: [{ resource: { id: 'one' } }, { resource: { id: 'two' } }],
              _meta: {
                page: 0,
                pageSize: 50,
                totalPages: 1,
                hasNextPage: false,
              },
            }),
          );
        return new Response(JSON.stringify(inventory));
      }),
    );
    render(<SandboxDataBrowser changeSetId="set-1" />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Patient 2 records' }),
    );
    fireEvent.click(await screen.findByRole('button', { name: 'one' }));
    fireEvent.click(await screen.findByRole('button', { name: 'two' }));
    expect(await screen.findByText(/new selection/)).toBeTruthy();
    await act(async () => {
      resolveFirst(
        new Response(
          JSON.stringify({ resource: { id: 'one', value: 'stale selection' } }),
        ),
      );
      await firstResponse;
    });
    expect(screen.queryByText(/stale selection/)).toBeNull();
    expect(screen.getByText(/new selection/)).toBeTruthy();
  });

  it('reloads and clears selection when the change set changes', async () => {
    const fetchMock = vi.fn(async (url: RequestInfo | URL) =>
      String(url).includes('?page=')
        ? new Response(
            JSON.stringify({
              resourceType: 'Bundle',
              type: 'collection',
              entry: [],
              _meta: {
                page: 0,
                pageSize: 50,
                totalPages: 0,
                hasNextPage: false,
              },
            }),
          )
        : new Response(JSON.stringify(inventory)),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { rerender } = render(<SandboxDataBrowser changeSetId="first" />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Patient 2 records' }),
    );
    expect(await screen.findByText('No resources on this page.')).toBeTruthy();
    rerender(<SandboxDataBrowser changeSetId="second" />);
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/second/sandbox/resources'),
        expect.anything(),
      ),
    );
    expect(
      within(screen.getByRole('region', { name: 'Sandbox data' })).queryByRole(
        'region',
        { name: 'Patient resources' },
      ),
    ).toBeNull();
  });
});
