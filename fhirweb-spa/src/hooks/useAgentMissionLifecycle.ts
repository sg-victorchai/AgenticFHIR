import { useCallback, useEffect, useRef } from 'react';
import type { FHIREventNotification } from './useSSESubscription';
import { useSSESubscription } from './useSSESubscription';
import type { MissionExecutionResult } from '../types/agent';

const MISSION_WAIT_TIMEOUT_MS = 15000;
const FALLBACK_POLL_INTERVAL_MS = 3000;
const MISSION_FINAL_TIMEOUT_MS = 60000;

export type MissionInterventionResolution<T = unknown> =
  | { outcome: 'continue' }
  | { outcome: 'suspend'; value?: T };

export type MissionLifecycleEvent =
  | { type: 'submitting'; goal: string }
  | { type: 'started'; mission: MissionExecutionResult }
  | { type: 'completed'; mission: MissionExecutionResult }
  | { type: 'intervention'; mission: MissionExecutionResult; value?: unknown }
  | { type: 'failed'; message: string }
  | { type: 'request-error'; message: string }
  | { type: 'timeout' };

interface AgentMissionLifecycleOptions<TIntervention> {
  enabled: boolean;
  missionTimeoutMs?: number;
  submitMission: (goal: string) => Promise<MissionExecutionResult>;
  fetchMissionStatus: (missionId: string) => Promise<MissionExecutionResult>;
  onAwaitingIntervention: (
    mission: MissionExecutionResult,
  ) => Promise<MissionInterventionResolution<TIntervention>>;
  onEvent: (event: MissionLifecycleEvent) => void;
}

export const useAgentMissionLifecycle = <TIntervention = unknown>(
  options: AgentMissionLifecycleOptions<TIntervention>,
) => {
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const activeMissionIdRef = useRef<string | null>(null);
  const resolvedRef = useRef(true);
  const submittingRef = useRef(false);
  const runIdRef = useRef(0);
  const checkingRunIdRef = useRef<number | null>(null);
  const overallTimeoutRef = useRef<ReturnType<typeof setTimeout>>();
  const finalTimeoutRef = useRef<ReturnType<typeof setTimeout>>();
  const fallbackPollIntervalRef = useRef<ReturnType<typeof setInterval>>();

  const clearWatchers = () => {
    if (overallTimeoutRef.current) clearTimeout(overallTimeoutRef.current);
    if (finalTimeoutRef.current) clearTimeout(finalTimeoutRef.current);
    if (fallbackPollIntervalRef.current)
      clearInterval(fallbackPollIntervalRef.current);
    overallTimeoutRef.current = undefined;
    finalTimeoutRef.current = undefined;
    fallbackPollIntervalRef.current = undefined;
  };

  const cancel = useCallback(() => {
    runIdRef.current += 1;
    resolvedRef.current = true;
    submittingRef.current = false;
    checkingRunIdRef.current = null;
    activeMissionIdRef.current = null;
    clearWatchers();
  }, []);

  const isCurrentRun = (runId: number) =>
    runId === runIdRef.current && !resolvedRef.current;

  const checkMissionOnce = async (missionId: string, runId: number) => {
    if (!isCurrentRun(runId) || checkingRunIdRef.current === runId) return;
    checkingRunIdRef.current = runId;

    try {
      const mission = await optionsRef.current.fetchMissionStatus(missionId);
      if (!isCurrentRun(runId)) return;

      if (mission.status === 'COMPLETED') {
        resolvedRef.current = true;
        clearWatchers();
        optionsRef.current.onEvent({ type: 'completed', mission });
      } else if (mission.status === 'FAILED') {
        resolvedRef.current = true;
        clearWatchers();
        optionsRef.current.onEvent({
          type: 'failed',
          message: mission.failureReason || 'Mission execution failed',
        });
      } else if (mission.status === 'AWAITING_INTERVENTION') {
        let resolution: MissionInterventionResolution<TIntervention> = {
          outcome: 'continue',
        };
        try {
          resolution = await optionsRef.current.onAwaitingIntervention(mission);
        } catch {
          // A transient intervention lookup should leave the mission watch active.
        }
        if (!isCurrentRun(runId) || resolution.outcome !== 'suspend') return;
        resolvedRef.current = true;
        clearWatchers();
        optionsRef.current.onEvent({
          type: 'intervention',
          mission,
          value: resolution.value,
        });
      }
    } catch {
      // Transient errors are covered by SSE, fallback polling, or the timeout.
    } finally {
      if (checkingRunIdRef.current === runId) checkingRunIdRef.current = null;
    }
  };

  const watchMission = (missionId: string, runId: number) => {
    clearWatchers();
    activeMissionIdRef.current = missionId;

    overallTimeoutRef.current = setTimeout(() => {
      if (!isCurrentRun(runId)) return;
      fallbackPollIntervalRef.current = setInterval(() => {
        void checkMissionOnce(missionId, runId);
      }, FALLBACK_POLL_INTERVAL_MS);
      finalTimeoutRef.current = setTimeout(() => {
        if (!isCurrentRun(runId)) return;
        resolvedRef.current = true;
        clearWatchers();
        optionsRef.current.onEvent({ type: 'timeout' });
      }, optionsRef.current.missionTimeoutMs ?? MISSION_FINAL_TIMEOUT_MS);
    }, MISSION_WAIT_TIMEOUT_MS);

    // Close the race where the mission changes state before the SSE watch starts.
    void checkMissionOnce(missionId, runId);
  };

  const subscription = useSSESubscription({
    topics: ['AgentMission'],
    actions: ['update'],
    autoConnect: false,
    onEvent: (event: FHIREventNotification) => {
      if (
        optionsRef.current.enabled &&
        !resolvedRef.current &&
        event.resourceType === 'AgentMission' &&
        event.resourceId === activeMissionIdRef.current
      ) {
        void checkMissionOnce(event.resourceId, runIdRef.current);
      }
    },
  });

  useEffect(() => {
    if (options.enabled) {
      void subscription.connect();
    } else {
      cancel();
    }

    return () => {
      cancel();
      subscription.disconnect();
    };
  }, [options.enabled, cancel]);

  const submit = async (goal: string) => {
    if (
      !optionsRef.current.enabled ||
      submittingRef.current ||
      !resolvedRef.current
    )
      return;

    const runId = ++runIdRef.current;
    resolvedRef.current = false;
    submittingRef.current = true;
    activeMissionIdRef.current = null;
    optionsRef.current.onEvent({ type: 'submitting', goal });

    try {
      const mission = await optionsRef.current.submitMission(goal);
      if (!isCurrentRun(runId)) return;
      submittingRef.current = false;

      if (!mission.missionId) {
        resolvedRef.current = true;
        optionsRef.current.onEvent({
          type: 'request-error',
          message: 'No mission ID returned by the agent service.',
        });
        return;
      }

      activeMissionIdRef.current = mission.missionId;
      optionsRef.current.onEvent({ type: 'started', mission });

      if (mission.status === 'COMPLETED' && mission.outputs?.response) {
        resolvedRef.current = true;
        optionsRef.current.onEvent({ type: 'completed', mission });
        return;
      }

      if (mission.status === 'FAILED') {
        resolvedRef.current = true;
        optionsRef.current.onEvent({
          type: 'failed',
          message: mission.failureReason || 'Mission execution failed.',
        });
        return;
      }

      watchMission(mission.missionId, runId);
    } catch (error) {
      if (!isCurrentRun(runId)) return;
      resolvedRef.current = true;
      submittingRef.current = false;
      optionsRef.current.onEvent({
        type: 'request-error',
        message:
          (error as { message?: string } | null)?.message ||
          'Failed to send message. Please try again.',
      });
    }
  };

  const watch = (missionId: string) => {
    if (!optionsRef.current.enabled) return;
    if (!resolvedRef.current && activeMissionIdRef.current === missionId)
      return;
    const runId = ++runIdRef.current;
    resolvedRef.current = false;
    watchMission(missionId, runId);
  };

  return { submit, watch, cancel };
};
