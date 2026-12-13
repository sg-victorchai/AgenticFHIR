import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { changeSetAction } from '../services/serviceChangeSetService';
import { useServiceChangeSetDiscard } from './useServiceChangeSetDiscard';

const service = vi.hoisted(() => ({
  get: vi.fn(),
  action: vi.fn(),
  ChangeSetError: class extends Error {
    status: number;
    problems: Array<{ item?: string; path?: string; message: string }>;

    constructor(
      message: string,
      status: number,
      problems: Array<{ item?: string; path?: string; message: string }> = [],
    ) {
      super(message);
      this.status = status;
      this.problems = problems;
    }
  },
}));

vi.mock('../services/serviceChangeSetService', async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import('../services/serviceChangeSetService')
    >();
  return {
    ...actual,
    getServiceChangeSet: service.get,
    changeSetAction: service.action,
    ChangeSetError: service.ChangeSetError,
  };
});

afterEach(() => vi.clearAllMocks());

const changeSet = {
  serviceChangeSetId: 'set-1',
  title: 'Onboarding session 00000000-0000-0000-0000-000000000001',
  items: [{ type: 'RESOURCE_CONFIG', key: 'PurchaseOrder' }],
  permissions: { canDiscard: true },
} as any;

function setup() {
  const callbacks = {
    isBusy: false,
    onBusy: vi.fn(),
    onError: vi.fn(),
    onNotice: vi.fn(),
    onRefresh: vi.fn(),
    onClearSelection: vi.fn(),
  };
  return {
    callbacks,
    ...renderHook(() => useServiceChangeSetDiscard(callbacks)),
  };
}

describe('useServiceChangeSetDiscard', () => {
  it('prepares a typed confirmation target using a fresh ETag and permission', async () => {
    service.get.mockResolvedValue({ etag: 'etag-1', data: changeSet });
    const { result, callbacks } = setup();
    await act(async () => {
      await result.current.prepare(changeSet, {});
    });
    expect(result.current.target).toEqual({
      id: 'set-1',
      name: 'Purchase Order Onboarding Set',
      etag: 'etag-1',
    });
    expect(callbacks.onBusy).toHaveBeenNthCalledWith(1, true);
    expect(callbacks.onBusy).toHaveBeenLastCalledWith(false);
  });

  it('discards with the prepared ETag and clears the selected workspace', async () => {
    service.get.mockResolvedValue({ etag: 'etag-1', data: changeSet });
    service.action.mockResolvedValue(undefined);
    const { result, callbacks } = setup();
    await act(async () => result.current.prepare(changeSet, {}));
    await act(async () => result.current.discard());
    expect(changeSetAction).toHaveBeenCalledWith('set-1', 'discard', 'etag-1');
    expect(callbacks.onClearSelection).toHaveBeenCalledOnce();
    expect(callbacks.onNotice).toHaveBeenCalledWith(
      'Onboarding set discarded. Its record remains available for history.',
    );
    expect(callbacks.onRefresh).toHaveBeenCalledOnce();
    expect(result.current.target).toBeNull();
  });

  it('fails closed when the ETag or discard permission is missing', async () => {
    const { result, callbacks } = setup();
    service.get.mockResolvedValueOnce({ etag: null, data: changeSet });
    await act(async () => result.current.prepare(changeSet, {}));
    expect(callbacks.onError).toHaveBeenCalledWith(
      'This onboarding set has no ETag. Reload before continuing.',
    );
    service.get.mockResolvedValueOnce({
      etag: 'etag-2',
      data: { ...changeSet, permissions: { canDiscard: false } },
    });
    await act(async () => result.current.prepare(changeSet, {}));
    expect(callbacks.onError).toHaveBeenCalledWith(
      'You do not have permission to discard this onboarding set.',
    );
    expect(result.current.target).toBeNull();
  });

  it('refreshes and rejects when the set title changed before discard', async () => {
    service.get.mockResolvedValue({
      etag: 'etag-3',
      data: { ...changeSet, title: 'Renamed set' },
    });
    const { result, callbacks } = setup();
    await act(async () => result.current.prepare(changeSet, {}));
    expect(callbacks.onRefresh).toHaveBeenCalledOnce();
    expect(callbacks.onError).toHaveBeenCalledWith(
      'The onboarding set name changed. Review the refreshed set before discarding it.',
    );
    expect(result.current.target).toBeNull();
  });
});
