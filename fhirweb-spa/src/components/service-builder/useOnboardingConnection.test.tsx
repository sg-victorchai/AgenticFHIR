import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { streamOnboardingSession } from '../../services/configuredAssetsService';
import { useOnboardingConnection } from './useOnboardingConnection';

vi.mock('../../services/configuredAssetsService', () => ({
  streamOnboardingSession: vi.fn(),
}));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
});

describe('onboarding connection ownership', () => {
  it('retries with backoff and cancels pending reconnect when scope changes', async () => {
    vi.useFakeTimers();
    vi.mocked(streamOnboardingSession).mockRejectedValue(
      new Error('Disconnected'),
    );
    const onError = vi.fn();
    const onSessionError = vi.fn();
    const { rerender, unmount } = renderHook(
      ({ id }) => useOnboardingConnection(id, false, onError, onSessionError),
      { initialProps: { id: 'one' } },
    );
    await act(async () => {});
    expect(streamOnboardingSession).toHaveBeenCalledTimes(1);
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(streamOnboardingSession).toHaveBeenCalledTimes(2);
    const previousSignal = vi.mocked(streamOnboardingSession).mock.calls[1][2];
    rerender({ id: 'two' });
    await act(async () => {});
    expect(previousSignal?.aborted).toBe(true);
    expect(streamOnboardingSession).toHaveBeenCalledTimes(3);
    unmount();
    await act(() => vi.advanceTimersByTimeAsync(30000));
    expect(streamOnboardingSession).toHaveBeenCalledTimes(3);
    expect(onError).toHaveBeenCalledWith(
      'Reconnecting to the onboarding session…',
    );
  });
  it('reports connection and session errors and never reconnects completed sessions', () => {
    vi.mocked(streamOnboardingSession).mockImplementation((_id, onEvent) => {
      onEvent({ type: 'connected', data: '' });
      onEvent({ type: 'error', data: 'Session unavailable' });
      return new Promise<void>(() => {});
    });
    const onError = vi.fn();
    const onSessionError = vi.fn();
    const { result, rerender } = renderHook(
      ({ complete }) =>
        useOnboardingConnection('one', complete, onError, onSessionError),
      { initialProps: { complete: false } },
    );
    expect(result.current).toBe(false);
    expect(onSessionError).toHaveBeenCalledWith('Session unavailable');
    const signal = vi.mocked(streamOnboardingSession).mock.calls[0][2];
    rerender({ complete: true });
    expect(signal?.aborted).toBe(true);
    expect(streamOnboardingSession).toHaveBeenCalledOnce();
  });
});
