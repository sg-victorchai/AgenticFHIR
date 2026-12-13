import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  changeSetAction,
  ChangeSetError,
} from '../services/serviceChangeSetService';
import useServiceChangeSetReviewActions from './useServiceChangeSetReviewActions';

vi.mock('../services/serviceChangeSetService', async (importOriginal) => {
  const service =
    await importOriginal<
      typeof import('../services/serviceChangeSetService')
    >();
  return { ...service, changeSetAction: vi.fn() };
});

const createCallbacks = () => ({
  onBusy: vi.fn(),
  onError: vi.fn(),
  onNotice: vi.fn(),
  onRefresh: vi.fn(),
  onSuccess: vi.fn(),
  onConflict: vi.fn(),
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('useServiceChangeSetReviewActions', () => {
  it.each([
    ['promote', undefined],
    ['submit', undefined],
    ['approve', undefined],
    ['reject', { note: 'Please revise this.' }],
    ['retract', undefined],
  ] as const)(
    'sends %s with the selected set ETag and expected payload',
    async (action, payload) => {
      const callbacks = createCallbacks();
      const { result } = renderHook(() =>
        useServiceChangeSetReviewActions(callbacks),
      );

      await act(async () => {
        await result.current('set-42', action, '"etag-9"', {
          note: payload?.note,
        });
      });

      expect(changeSetAction).toHaveBeenCalledWith(
        'set-42',
        action,
        '"etag-9"',
        payload,
      );
      expect(callbacks.onBusy.mock.calls).toEqual([[true], [false]]);
      expect(callbacks.onSuccess).toHaveBeenCalledOnce();
      expect(callbacks.onRefresh).toHaveBeenCalledOnce();
    },
  );

  it('trims and includes reject notes, selected items, and element reference', async () => {
    const callbacks = createCallbacks();
    const { result } = renderHook(() =>
      useServiceChangeSetReviewActions(callbacks),
    );

    await act(async () => {
      await result.current('set-42', 'reject', '"etag-9"', {
        note: '  Please revise this.  ',
        items: ['BUSINESS_RULE:rule-1'],
        elementRef: '  Plan.activity  ',
      });
    });

    expect(changeSetAction).toHaveBeenCalledWith(
      'set-42',
      'reject',
      '"etag-9"',
      {
        note: 'Please revise this.',
        items: ['BUSINESS_RULE:rule-1'],
        elementRef: 'Plan.activity',
      },
    );
  });

  it('refreshes after a stale ETag conflict without reporting success', async () => {
    const callbacks = createCallbacks();
    vi.mocked(changeSetAction).mockRejectedValueOnce(
      new ChangeSetError('Conflict', 412),
    );
    const { result } = renderHook(() =>
      useServiceChangeSetReviewActions(callbacks),
    );

    await act(async () => {
      await result.current('set-42', 'retract', '"stale"');
    });

    expect(callbacks.onConflict).toHaveBeenCalledOnce();
    expect(callbacks.onError).toHaveBeenLastCalledWith(
      'Someone changed this onboarding set. Review the refreshed version before continuing.',
    );
    expect(callbacks.onRefresh).toHaveBeenCalledOnce();
    expect(callbacks.onSuccess).not.toHaveBeenCalled();
    expect(callbacks.onBusy.mock.calls).toEqual([[true], [false]]);
  });

  it('reports service problems and always clears busy state', async () => {
    const callbacks = createCallbacks();
    vi.mocked(changeSetAction).mockRejectedValueOnce(
      new ChangeSetError('Invalid change set', 400, [
        { item: 'rule-1', path: 'condition', message: 'is required' },
      ]),
    );
    const { result } = renderHook(() =>
      useServiceChangeSetReviewActions(callbacks),
    );

    await act(async () => {
      await result.current('set-42', 'submit', '"etag-9"');
    });

    expect(callbacks.onError).toHaveBeenLastCalledWith(
      'Invalid change set\nrule-1: condition: is required',
    );
    expect(callbacks.onBusy.mock.calls).toEqual([[true], [false]]);
    expect(callbacks.onRefresh).not.toHaveBeenCalled();
    expect(callbacks.onSuccess).not.toHaveBeenCalled();
  });

  it('does not send a reject action without a non-empty review note', async () => {
    const callbacks = createCallbacks();
    const { result } = renderHook(() =>
      useServiceChangeSetReviewActions(callbacks),
    );

    await act(async () => {
      await result.current('set-42', 'reject', '"etag-9"', { note: '  ' });
    });

    expect(changeSetAction).not.toHaveBeenCalled();
    expect(callbacks.onBusy).not.toHaveBeenCalled();
  });
});
