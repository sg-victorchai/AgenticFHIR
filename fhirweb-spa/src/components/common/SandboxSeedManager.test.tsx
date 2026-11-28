import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SandboxSeedManager from './SandboxSeedManager';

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

const seed = {
  runId: 'run/1',
  label: 'Baseline',
  replay: true,
  source: 'bundle',
  loaded: { Patient: 2 },
  actor: 'alice',
  startedAt: '2026-10-15',
  via: 'PORTAL',
};

describe('SandboxSeedManager', () => {
  it('loads test data as a sandbox seed and refreshes the list', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit) =>
        new Response(JSON.stringify(init?.method === 'POST' ? {} : [seed])),
    );
    vi.stubGlobal('fetch', fetchMock);
    const onChanged = vi.fn();
    render(
      <SandboxSeedManager changeSetId="target" canEdit onChanged={onChanged} />,
    );
    await screen.findByText('Seed 1 · Patient: 2');
    fireEvent.change(screen.getByLabelText('FHIR Bundle or resource array'), {
      target: { value: '[{"resourceType":"Organization"}]' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Load test data' }));
    expect(await screen.findByText('Test data loaded.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/target/sandbox/$seed'),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ resources: [{ resourceType: 'Organization' }] }),
      }),
    );
    expect(onChanged).toHaveBeenCalledTimes(1);
  });
  it('copies seeds from another change set and reloads the list', async () => {
    const copied = { ...seed, runId: 'copied-1', label: 'Copied' };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify([seed])))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: 'OK', copied: ['copied-1'] })),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify([seed, copied])));
    const onChanged = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(
      <SandboxSeedManager changeSetId="target" canEdit onChanged={onChanged} />,
    );
    expect(await screen.findByText('Seed 1 · Patient: 2')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Source Onboarding Set ID'), {
      target: { value: ' source ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Copy seed data' }));
    expect(await screen.findByText('Seed 2 · Patient: 2')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/target/sandbox/$seed'),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ fromServiceChangeSetId: 'source' }),
      }),
    );
    expect(onChanged).toHaveBeenCalledTimes(1);
  });
  it('loads and updates seeds through authenticated sandbox endpoints', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit) =>
        new Response(JSON.stringify(init?.method === 'GET' ? [seed] : {})),
    );
    const onChanged = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(
      <SandboxSeedManager changeSetId="set/1" canEdit onChanged={onChanged} />,
    );
    expect(await screen.findByText('Seed 1 · Patient: 2')).toBeTruthy();
    expect(screen.getByText(/Source: bundle.*Patient: 2/)).toBeTruthy();
    expect(screen.getByText(/alice.*2026-10-15.*PORTAL/)).toBeTruthy();
    expect(screen.queryByLabelText('Seed run label')).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Save seed label' }),
    ).toBeNull();
    fireEvent.click(
      screen.getByRole('checkbox', { name: 'Replay this seed on reset' }),
    );
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
      expect.stringContaining('/set%2F1/sandbox/seeds'),
      expect.stringContaining('/set%2F1/sandbox/seeds/run%2F1'),
    ]);
    expect(fetchMock.mock.calls[1][1]).toMatchObject({
      method: 'PATCH',
      body: JSON.stringify({ replay: false }),
    });
    for (const [, options] of fetchMock.mock.calls)
      expect(options).toMatchObject({
        credentials: 'include',
        headers: {
          'X-Tenant-ID': expect.any(String),
          Authorization: 'Bearer test-token',
        },
      });
  });

  it('requires confirmation before reset and shows replay failures', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit) =>
        new Response(
          JSON.stringify(
            init?.method === 'POST'
              ? {
                  resetRunId: 'reset-1',
                  deleted: { Patient: 3 },
                  replayed: [
                    {
                      seedRunId: 'run/1',
                      label: 'Baseline',
                      status: 422,
                      error: 'Invalid patient',
                    },
                  ],
                }
              : [seed],
          ),
        ),
    );
    const confirm = vi
      .fn()
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);
    const onChanged = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('confirm', confirm);
    render(
      <SandboxSeedManager changeSetId="set-1" canEdit onChanged={onChanged} />,
    );
    await screen.findByText('Seed 1 · Patient: 2');
    fireEvent.click(screen.getByRole('button', { name: 'Reset sandbox' }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Reset sandbox' }));
    expect(
      await screen.findByText(
        /Seed 1 · Patient: 2: status 422.*Invalid patient/,
      ),
    ).toBeTruthy();
    expect(screen.getByText('Deleted: Patient: 3')).toBeTruthy();
    expect(confirm).toHaveBeenCalledWith(
      "Delete the sandbox's data and load the seeds again?",
    );
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/set-1/sandbox/$reset'),
      expect.objectContaining({ method: 'POST' }),
    );
    expect(onChanged).toHaveBeenCalledTimes(1);
  });

  it('disables mutations without permission and reports request errors', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit) =>
        init?.method === 'GET'
          ? new Response(JSON.stringify([seed]))
          : new Response(JSON.stringify({ message: 'Access denied' }), {
              status: 403,
            }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { rerender } = render(
      <SandboxSeedManager changeSetId="set-1" canEdit={false} />,
    );
    expect(await screen.findByText('Seed 1 · Patient: 2')).toBeTruthy();
    expect(
      screen.getByRole('checkbox', { name: 'Replay this seed on reset' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Reset sandbox' }),
    ).toBeDisabled();
    rerender(<SandboxSeedManager changeSetId="set-1" canEdit />);
    fireEvent.click(
      screen.getByRole('checkbox', { name: 'Replay this seed on reset' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Access denied');
    expect(
      screen.getByRole('checkbox', { name: 'Replay this seed on reset' }),
    ).toBeChecked();
  });

  it('disables reset and reports a failed seed load', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            issue: [{ diagnostics: 'Unable to access sandbox' }],
          }),
          { status: 403 },
        ),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(<SandboxSeedManager changeSetId="set-1" canEdit />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to access sandbox',
    );
    expect(
      screen.getByRole('button', { name: 'Reset sandbox' }),
    ).toBeDisabled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('ignores late mutation results after changing the change set or unmounting', async () => {
    let resolvePatch!: (response: Response) => void;
    const patch = new Promise<Response>((resolve) => {
      resolvePatch = resolve;
    });
    const onChanged = vi.fn();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) =>
        init?.method === 'PATCH' ? patch : new Response(JSON.stringify([seed])),
      ),
    );
    const { rerender, unmount } = render(
      <SandboxSeedManager changeSetId="first" canEdit onChanged={onChanged} />,
    );
    fireEvent.click(
      await screen.findByRole('checkbox', {
        name: 'Replay this seed on reset',
      }),
    );
    rerender(
      <SandboxSeedManager changeSetId="second" canEdit onChanged={onChanged} />,
    );
    await screen.findByText('Seed 1 · Patient: 2');
    await act(async () => {
      resolvePatch(new Response('{}'));
      await patch;
    });
    expect(onChanged).not.toHaveBeenCalled();
    expect(
      screen.getByRole('checkbox', { name: 'Replay this seed on reset' }),
    ).toBeChecked();
    unmount();
  });

  it('ignores a stale load from a restarted effect', async () => {
    let resolveFirst!: (response: Response) => void;
    const first = new Promise<Response>((resolve) => {
      resolveFirst = resolve;
    });
    const fetchMock = vi
      .fn()
      .mockReturnValueOnce(first)
      .mockResolvedValueOnce(new Response(JSON.stringify([seed])));
    vi.stubGlobal('fetch', fetchMock);
    render(
      <StrictMode>
        <SandboxSeedManager changeSetId="set-1" canEdit />
      </StrictMode>,
    );
    expect(await screen.findByText('Seed 1 · Patient: 2')).toBeTruthy();
    await act(async () => {
      resolveFirst(
        new Response(JSON.stringify([{ ...seed, loaded: { Stale: 9 } }])),
      );
      await first;
    });
    expect(screen.queryByText('Seed 1 · Stale: 9')).toBeNull();
    expect(screen.getByText('Seed 1 · Patient: 2')).toBeTruthy();
  });

  it('ignores a reset completion after unmount and displays reset failures', async () => {
    let resolveReset!: (response: Response) => void;
    const reset = new Promise<Response>((resolve) => {
      resolveReset = resolve;
    });
    const onChanged = vi.fn();
    vi.stubGlobal(
      'confirm',
      vi.fn(() => true),
    );
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) =>
        init?.method === 'POST' ? reset : new Response(JSON.stringify([seed])),
      ),
    );
    const { unmount } = render(
      <SandboxSeedManager changeSetId="set-1" canEdit onChanged={onChanged} />,
    );
    await screen.findByText('Seed 1 · Patient: 2');
    fireEvent.click(screen.getByRole('button', { name: 'Reset sandbox' }));
    unmount();
    await act(async () => {
      resolveReset(
        new Response(
          JSON.stringify({ resetRunId: 'reset', deleted: {}, replayed: [] }),
        ),
      );
      await reset;
    });
    expect(onChanged).not.toHaveBeenCalled();

    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) =>
        init?.method === 'POST'
          ? new Response(JSON.stringify({ error: 'Sandbox closed' }), {
              status: 410,
            })
          : new Response(JSON.stringify([seed])),
      ),
    );
    render(<SandboxSeedManager changeSetId="closed" canEdit />);
    await screen.findByText('Seed 1 · Patient: 2');
    fireEvent.click(screen.getByRole('button', { name: 'Reset sandbox' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Sandbox closed',
    );
  });
});
