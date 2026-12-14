import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendOnboardingMessage } from '../../services/configuredAssetsService';
import { useOnboardingTurn } from './useOnboardingTurn';

vi.mock('../../services/configuredAssetsService', () => ({
  sendOnboardingMessage: vi.fn(),
}));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
});
const events = () => ({
  onStart: vi.fn(),
  onToken: vi.fn(),
  onPhase: vi.fn(),
  onRefresh: vi.fn(),
  onError: vi.fn(),
});

describe('onboarding turn ownership', () => {
  it('keeps tokens separate, filters internal/empty messages, and refreshes incomplete outcomes', async () => {
    vi.mocked(sendOnboardingMessage).mockImplementation(
      async (_id, _message, onEvent) => {
        onEvent({ type: 'token', data: '\u200b' });
        onEvent({ type: 'token', data: '[call_internal]' });
        onEvent({ type: 'token', data: 'One' });
        onEvent({ type: 'token', data: 'Two' });
        onEvent({ type: 'phase', data: '' });
        onEvent({ type: 'done', data: 'timed_out' });
      },
    );
    const callbacks = events();
    const { result } = renderHook(() =>
      useOnboardingTurn('session', false, callbacks),
    );
    await act(() => result.current.streamTurn('Request'));
    expect(callbacks.onToken.mock.calls).toEqual([['One'], ['Two']]);
    expect(callbacks.onPhase).toHaveBeenCalledWith('session');
    expect(callbacks.onRefresh).toHaveBeenCalledWith('session', true);
    expect(callbacks.onError).toHaveBeenCalledWith(
      expect.stringContaining('timed out before completion'),
    );
    expect(result.current.sending).toBe(false);
  });
  it('guards duplicate turns and aborts after inactivity while clearing timers', async () => {
    vi.useFakeTimers();
    vi.mocked(sendOnboardingMessage).mockImplementation(
      (_id, _message, _onEvent, signal) =>
        new Promise<void>((resolve) =>
          signal?.addEventListener('abort', () => resolve(), { once: true }),
        ),
    );
    const callbacks = events();
    const { result } = renderHook(() =>
      useOnboardingTurn('session', false, callbacks),
    );
    let turn: Promise<void>;
    act(() => {
      turn = result.current.streamTurn('First');
    });
    await act(() => result.current.streamTurn('Duplicate'));
    expect(sendOnboardingMessage).toHaveBeenCalledOnce();
    await act(() => vi.advanceTimersByTimeAsync(30000));
    expect(result.current.slowTurn).toBe(true);
    await act(() => vi.advanceTimersByTimeAsync(15000));
    await act(async () => {
      await turn;
    });
    expect(vi.mocked(sendOnboardingMessage).mock.calls[0][3]?.aborted).toBe(
      true,
    );
    expect(callbacks.onError).toHaveBeenCalledWith(
      expect.stringContaining('connection stopped responding'),
    );
    expect(result.current.sending).toBe(false);
    expect(result.current.slowTurn).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
  it('ignores late events after unmount and preserves storage-specific slow timeout', async () => {
    vi.useFakeTimers();
    let emit: Parameters<typeof sendOnboardingMessage>[2] | undefined;
    vi.mocked(sendOnboardingMessage).mockImplementation(
      (_id, _message, onEvent, signal) => {
        emit = onEvent;
        return new Promise<void>((resolve) =>
          signal?.addEventListener('abort', () => resolve(), { once: true }),
        );
      },
    );
    const callbacks = events();
    const { result, unmount } = renderHook(() =>
      useOnboardingTurn('session', true, callbacks),
    );
    let turn: Promise<void>;
    act(() => {
      turn = result.current.streamTurn('Request');
    });
    await act(() => vi.advanceTimersByTimeAsync(30000));
    expect(result.current.slowTurn).toBe(false);
    unmount();
    emit?.({ type: 'token', data: 'Late response' });
    await act(async () => {
      await turn;
    });
    expect(callbacks.onToken).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});
