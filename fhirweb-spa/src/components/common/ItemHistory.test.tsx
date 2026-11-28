import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ItemHistory from './ItemHistory';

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

const promotion = {
  serviceChangeSetId: 'set/1',
  origin: 'PORTAL',
  action: 'UPDATE',
  promotedBy: 'alice',
  promotedAt: '2026-11-06T14:02:00Z',
  reviewedBy: 'bob',
  previousContent: { value: '<script>old</script>' },
  promotedContent: { value: 'new' },
};

describe('ItemHistory', () => {
  it('fetches encoded item keys with authentication and renders history safely', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response(JSON.stringify([promotion])),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(
      <ItemHistory
        itemType="CONFORMANCE"
        itemKey="http://example.org/a?x=1&y=two words"
        onOpenChangeSet={vi.fn()}
      />,
    );

    expect(await screen.findByText(/reviewed by bob/)).toBeTruthy();
    const [url, options] = fetchMock.mock.calls[0];
    expect(String(url)).toContain(
      'itemType=CONFORMANCE&itemKey=http%3A%2F%2Fexample.org%2Fa%3Fx%3D1%26y%3Dtwo+words',
    );
    expect(options).toMatchObject({
      method: 'GET',
      credentials: 'include',
      headers: {
        'X-Tenant-ID': expect.any(String),
        Authorization: 'Bearer test-token',
      },
    });
    fireEvent.click(screen.getByText('Diff'));
    expect(screen.getByText(/<script>old<\/script>/)).toBeTruthy();
    expect(document.querySelector('script')).toBeNull();
    expect(screen.getByText(/"new"/)).toBeTruthy();
  });

  it('only creates a revert draft after confirmation and opens the returned ID', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit) =>
        new Response(
          JSON.stringify(
            init?.method === 'POST'
              ? { serviceChangeSetId: 'new-draft' }
              : [promotion],
          ),
        ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const confirm = vi
      .spyOn(window, 'confirm')
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);
    const onOpenChangeSet = vi.fn();
    render(
      <ItemHistory
        itemType="BUSINESS_RULE"
        itemKey="rule"
        onOpenChangeSet={onOpenChangeSet}
      />,
    );
    const button = await screen.findByRole('button', { name: 'Revert' });
    fireEvent.click(button);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(onOpenChangeSet).not.toHaveBeenCalled();
    fireEvent.click(button);
    await waitFor(() =>
      expect(onOpenChangeSet).toHaveBeenCalledWith('new-draft'),
    );
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[1][0])).toContain('/set%2F1/$revert');
    expect(fetchMock.mock.calls[1][1]).toMatchObject({
      method: 'POST',
      credentials: 'include',
      headers: {
        'X-Tenant-ID': expect.any(String),
        Authorization: 'Bearer test-token',
      },
    });
  });

  it('reports server errors without opening a draft', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit) =>
        init?.method === 'POST'
          ? new Response(JSON.stringify({ message: 'Cannot revert' }), {
              status: 409,
            })
          : new Response(JSON.stringify([promotion])),
    );
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const onOpenChangeSet = vi.fn();
    render(
      <ItemHistory
        itemType="BUSINESS_RULE"
        itemKey="rule"
        onOpenChangeSet={onOpenChangeSet}
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Revert' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot revert');
    expect(onOpenChangeSet).not.toHaveBeenCalled();
  });
});
