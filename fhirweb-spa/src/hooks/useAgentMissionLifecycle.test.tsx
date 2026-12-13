import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MissionExecutionResult } from '../types/agent';
import {
  useAgentMissionLifecycle,
  type MissionLifecycleEvent,
} from './useAgentMissionLifecycle';

const sseCapture = vi.hoisted(() => ({
  options: null as null | { onEvent: (event: any) => void },
}));

vi.mock('./useSSESubscription', () => ({
  useSSESubscription: (options: { onEvent: (event: any) => void }) => {
    sseCapture.options = options;
    return { connect: vi.fn(), disconnect: vi.fn() };
  },
}));

const createMission = (
  status: MissionExecutionResult['status'],
  overrides: Partial<MissionExecutionResult> = {},
): MissionExecutionResult => ({
  missionId: 'mission-1',
  status,
  goal: 'review the patient',
  ...overrides,
});

const emitMissionUpdate = () =>
  sseCapture.options?.onEvent({
    resourceType: 'AgentMission',
    resourceId: 'mission-1',
  });

const eventsOfType = (
  events: MissionLifecycleEvent[],
  type: MissionLifecycleEvent['type'],
) => events.filter((event) => event.type === type);

beforeEach(() => {
  vi.clearAllMocks();
  sseCapture.options = null;
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('useAgentMissionLifecycle', () => {
  it('resolves a running mission after a matching SSE update', async () => {
    const fetchMissionStatus = vi
      .fn()
      .mockResolvedValueOnce(createMission('RUNNING'))
      .mockResolvedValueOnce(
        createMission('COMPLETED', { outputs: { response: 'Finished' } }),
      );
    const events: MissionLifecycleEvent[] = [];
    const { result } = renderHook(() =>
      useAgentMissionLifecycle({
        enabled: true,
        submitMission: vi.fn().mockResolvedValue(createMission('RUNNING')),
        fetchMissionStatus,
        onAwaitingIntervention: vi
          .fn()
          .mockResolvedValue({ outcome: 'continue' }),
        onEvent: (event) => events.push(event),
      }),
    );

    await act(async () => result.current.submit('review the patient'));
    await waitFor(() => expect(fetchMissionStatus).toHaveBeenCalledTimes(1));
    act(emitMissionUpdate);

    await waitFor(() =>
      expect(eventsOfType(events, 'completed')).toHaveLength(1),
    );
    expect(fetchMissionStatus).toHaveBeenCalledTimes(2);
    expect(eventsOfType(events, 'started')).toHaveLength(1);
  });

  it('suppresses duplicate submissions while posting and while a mission is active', async () => {
    let resolveSubmission!: (mission: MissionExecutionResult) => void;
    const submitMission = vi.fn(
      () =>
        new Promise<MissionExecutionResult>((resolve) => {
          resolveSubmission = resolve;
        }),
    );
    const events: MissionLifecycleEvent[] = [];
    const { result } = renderHook(() =>
      useAgentMissionLifecycle({
        enabled: true,
        submitMission,
        fetchMissionStatus: vi.fn().mockResolvedValue(createMission('RUNNING')),
        onAwaitingIntervention: vi
          .fn()
          .mockResolvedValue({ outcome: 'continue' }),
        onEvent: (event) => events.push(event),
      }),
    );

    let firstSubmission!: Promise<void>;
    act(() => {
      firstSubmission = result.current.submit('first request');
      void result.current.submit('duplicate request');
    });
    expect(submitMission).toHaveBeenCalledOnce();
    expect(eventsOfType(events, 'submitting')).toHaveLength(1);

    await act(async () => {
      resolveSubmission(createMission('RUNNING'));
      await firstSubmission;
    });
    await waitFor(() => expect(submitMission).toHaveBeenCalledOnce());
    await act(async () => result.current.submit('another duplicate'));

    expect(submitMission).toHaveBeenCalledOnce();
    expect(eventsOfType(events, 'submitting')).toHaveLength(1);
  });

  it('uses fallback polling after the SSE head start', async () => {
    vi.useFakeTimers();
    const fetchMissionStatus = vi
      .fn()
      .mockResolvedValueOnce(createMission('RUNNING'))
      .mockResolvedValueOnce(
        createMission('COMPLETED', { outputs: { response: 'Polled' } }),
      );
    const events: MissionLifecycleEvent[] = [];
    const { result } = renderHook(() =>
      useAgentMissionLifecycle({
        enabled: true,
        submitMission: vi.fn().mockResolvedValue(createMission('RUNNING')),
        fetchMissionStatus,
        onAwaitingIntervention: vi
          .fn()
          .mockResolvedValue({ outcome: 'continue' }),
        onEvent: (event) => events.push(event),
      }),
    );

    await act(async () => result.current.submit('review the patient'));
    await act(async () => vi.advanceTimersByTimeAsync(18000));

    expect(fetchMissionStatus).toHaveBeenCalledTimes(2);
    expect(eventsOfType(events, 'completed')).toHaveLength(1);
  });

  it('reports timeout after the fallback window expires', async () => {
    vi.useFakeTimers();
    const events: MissionLifecycleEvent[] = [];
    const { result } = renderHook(() =>
      useAgentMissionLifecycle({
        enabled: true,
        missionTimeoutMs: 1000,
        submitMission: vi.fn().mockResolvedValue(createMission('RUNNING')),
        fetchMissionStatus: vi.fn().mockResolvedValue(createMission('RUNNING')),
        onAwaitingIntervention: vi
          .fn()
          .mockResolvedValue({ outcome: 'continue' }),
        onEvent: (event) => events.push(event),
      }),
    );

    await act(async () => result.current.submit('review the patient'));
    await act(async () => vi.advanceTimersByTimeAsync(16000));

    expect(eventsOfType(events, 'timeout')).toHaveLength(1);
  });

  it('keeps waiting when intervention is not ready and suspends once it is ready', async () => {
    const fetchMissionStatus = vi
      .fn()
      .mockResolvedValue(createMission('AWAITING_INTERVENTION'));
    const onAwaitingIntervention = vi
      .fn()
      .mockResolvedValueOnce({ outcome: 'continue' })
      .mockResolvedValue({ outcome: 'suspend' });
    const events: MissionLifecycleEvent[] = [];
    const { result } = renderHook(() =>
      useAgentMissionLifecycle({
        enabled: true,
        submitMission: vi.fn().mockResolvedValue(createMission('RUNNING')),
        fetchMissionStatus,
        onAwaitingIntervention,
        onEvent: (event) => events.push(event),
      }),
    );

    await act(async () => result.current.submit('review the patient'));
    await waitFor(() =>
      expect(onAwaitingIntervention).toHaveBeenCalledTimes(1),
    );
    act(emitMissionUpdate);
    await waitFor(() =>
      expect(onAwaitingIntervention).toHaveBeenCalledTimes(2),
    );
    act(emitMissionUpdate);
    await act(async () => Promise.resolve());
    expect(onAwaitingIntervention).toHaveBeenCalledTimes(2);

    await act(async () => result.current.watch('mission-1'));
    await waitFor(() =>
      expect(onAwaitingIntervention).toHaveBeenCalledTimes(3),
    );
    expect(eventsOfType(events, 'timeout')).toHaveLength(0);
  });

  it('clears watchers and ignores an in-flight status response after unmount', async () => {
    vi.useFakeTimers();
    let resolveStatus!: (mission: MissionExecutionResult) => void;
    const fetchMissionStatus = vi.fn(
      () =>
        new Promise<MissionExecutionResult>((resolve) => {
          resolveStatus = resolve;
        }),
    );
    const events: MissionLifecycleEvent[] = [];
    const { result, unmount } = renderHook(() =>
      useAgentMissionLifecycle({
        enabled: true,
        submitMission: vi.fn().mockResolvedValue(createMission('RUNNING')),
        fetchMissionStatus,
        onAwaitingIntervention: vi
          .fn()
          .mockResolvedValue({ outcome: 'continue' }),
        onEvent: (event) => events.push(event),
      }),
    );

    await act(async () => result.current.submit('review the patient'));
    expect(fetchMissionStatus).toHaveBeenCalledOnce();
    unmount();
    await act(async () => {
      resolveStatus(createMission('COMPLETED'));
      await Promise.resolve();
    });

    expect(eventsOfType(events, 'completed')).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});
