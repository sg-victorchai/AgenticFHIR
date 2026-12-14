import { renderHook, act } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useMissionRecordRefresh } from './useMissionRecordRefresh';

describe('useMissionRecordRefresh', () => {
  it('invalidates patient records when a mission reports created resources', () => {
    const invalidateRecords = vi.fn();
    const { result } = renderHook(() =>
      useMissionRecordRefresh(invalidateRecords),
    );

    expect(
      result.current.refreshIfWritten({
        missionId: 'mission-1',
        status: 'COMPLETED',
        goal: '',
        outputs: { createdResourceIds: ['CarePlan/careplan-1'] },
      }),
    ).toBe(true);
    expect(invalidateRecords).toHaveBeenCalledOnce();
  });

  it('invalidates after an approved HITL write, then clears the approval marker', () => {
    const invalidateRecords = vi.fn();
    const { result } = renderHook(() =>
      useMissionRecordRefresh(invalidateRecords),
    );

    act(() => result.current.markApprovedWrite());
    expect(
      result.current.refreshIfWritten({
        missionId: 'mission-2',
        status: 'COMPLETED',
        goal: '',
        outputs: {},
      }),
    ).toBe(true);
    expect(
      result.current.refreshIfWritten({
        missionId: 'mission-3',
        status: 'COMPLETED',
        goal: '',
        outputs: {},
      }),
    ).toBe(false);
    expect(invalidateRecords).toHaveBeenCalledOnce();
  });

  it('does not invalidate when a mission reports no writes', () => {
    const invalidateRecords = vi.fn();
    const { result } = renderHook(() =>
      useMissionRecordRefresh(invalidateRecords),
    );
    expect(
      result.current.refreshIfWritten({
        missionId: 'mission-4',
        status: 'COMPLETED',
        goal: '',
        outputs: {},
      }),
    ).toBe(false);
    expect(invalidateRecords).not.toHaveBeenCalled();
  });
});
