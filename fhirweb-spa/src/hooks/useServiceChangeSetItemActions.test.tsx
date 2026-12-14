import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ChangeSetError,
  markChangeSetStage,
  removeChangeSetItem,
  setChangeSetItemScope,
} from '../services/serviceChangeSetService';
import useServiceChangeSetItemActions from './useServiceChangeSetItemActions';

vi.mock('../services/serviceChangeSetService', async (importOriginal) => {
  const service =
    await importOriginal<
      typeof import('../services/serviceChangeSetService')
    >();
  return {
    ...service,
    markChangeSetStage: vi.fn(),
    removeChangeSetItem: vi.fn(),
    setChangeSetItemScope: vi.fn(),
  };
});

const createCallbacks = () => ({
  onBusy: vi.fn(),
  onError: vi.fn(),
  onNotice: vi.fn(),
  onRefresh: vi.fn(),
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('useServiceChangeSetItemActions', () => {
  it('marks a skipped test stage with the supplied reason', async () => {
    const callbacks = createCallbacks();
    const { result } = renderHook(() =>
      useServiceChangeSetItemActions(callbacks),
    );

    await act(async () => {
      await result.current.markStage('set-42', 7, 'SKIPPED', 'Not applicable');
    });

    expect(markChangeSetStage).toHaveBeenCalledWith(
      'set-42',
      7,
      'SKIPPED',
      'Not applicable',
    );
    expect(callbacks.onRefresh).toHaveBeenCalledOnce();
    expect(callbacks.onBusy.mock.calls).toEqual([[true], [false]]);
  });

  it('removes items and updates scope with the selected set ETag', async () => {
    const callbacks = createCallbacks();
    const { result } = renderHook(() =>
      useServiceChangeSetItemActions(callbacks),
    );

    await act(async () => {
      await result.current.removeItem(
        'set-42',
        'BUSINESS_RULE',
        'rule-1',
        '"etag-9"',
      );
      await result.current.setItemScope(
        'set-42',
        'BUSINESS_RULE',
        'rule-1',
        '"etag-9"',
        'ALL_TENANTS',
      );
    });

    expect(removeChangeSetItem).toHaveBeenCalledWith(
      'set-42',
      'BUSINESS_RULE',
      'rule-1',
      '"etag-9"',
    );
    expect(setChangeSetItemScope).toHaveBeenCalledWith(
      'set-42',
      'BUSINESS_RULE',
      'rule-1',
      '"etag-9"',
      'ALL_TENANTS',
    );
    expect(callbacks.onNotice).toHaveBeenCalledWith(
      'Item removed from the onboarding set.',
    );
    expect(callbacks.onRefresh).toHaveBeenCalledTimes(2);
  });

  it('does not mutate or change UI state when an item action has no ETag', async () => {
    const callbacks = createCallbacks();
    const { result } = renderHook(() =>
      useServiceChangeSetItemActions(callbacks),
    );

    await act(async () => {
      await result.current.removeItem(
        'set-42',
        'BUSINESS_RULE',
        'rule-1',
        null,
      );
      await result.current.setItemScope(
        'set-42',
        'BUSINESS_RULE',
        'rule-1',
        null,
        'TENANT',
      );
    });

    expect(removeChangeSetItem).not.toHaveBeenCalled();
    expect(setChangeSetItemScope).not.toHaveBeenCalled();
    expect(callbacks.onBusy).not.toHaveBeenCalled();
    expect(callbacks.onError).not.toHaveBeenCalled();
    expect(callbacks.onRefresh).not.toHaveBeenCalled();
  });

  it('reports a 412 conflict and refreshes the current set', async () => {
    const callbacks = createCallbacks();
    vi.mocked(removeChangeSetItem).mockRejectedValueOnce(
      new ChangeSetError('Conflict', 412),
    );
    const { result } = renderHook(() =>
      useServiceChangeSetItemActions(callbacks),
    );

    await act(async () => {
      await result.current.removeItem(
        'set-42',
        'BUSINESS_RULE',
        'rule-1',
        '"stale"',
      );
    });

    expect(callbacks.onError).toHaveBeenLastCalledWith(
      'Someone changed this onboarding set. Review the refreshed version before continuing.',
    );
    expect(callbacks.onRefresh).toHaveBeenCalledOnce();
    expect(callbacks.onBusy.mock.calls).toEqual([[true], [false]]);
  });
});
