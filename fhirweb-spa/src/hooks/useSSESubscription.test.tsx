import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSSESubscription } from './useSSESubscription';

vi.mock('../services/auth/oidc', () => ({
  getAuthenticatedHeaders: (headers: Record<string, string>) =>
    Promise.resolve(headers),
}));

const streamOf = (...chunks: string[]) =>
  new ReadableStream({
    start(controller) {
      chunks.forEach((chunk) =>
        controller.enqueue(new TextEncoder().encode(chunk)),
      );
      controller.close();
    },
  });

afterEach(() => vi.unstubAllGlobals());

describe('useSSESubscription', () => {
  it('delivers complete events and drops an unterminated one', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        body: streamOf(
          ': keepalive\n\ndata: {"resourceId":"a"}\r\n\r\ndata: {"resour',
          'ceId":"b"}\n\ndata: {"resourceId":"partial"}\n',
        ),
      }),
    );
    const onEvent = vi.fn();

    const { unmount } = renderHook(() =>
      useSSESubscription({ autoConnect: true, onEvent }),
    );

    await waitFor(() => expect(onEvent).toHaveBeenCalledTimes(2));
    expect(onEvent.mock.calls.map(([event]) => event.resourceId)).toEqual([
      'a',
      'b',
    ]);
    unmount();
  });
});
