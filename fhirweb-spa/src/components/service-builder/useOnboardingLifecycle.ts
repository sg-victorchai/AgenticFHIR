import { useCallback, useEffect, useRef, useState } from 'react';
import {
  abandonOnboardingSession,
  getOnboardingSession,
  listOnboardingSessions,
  type OnboardingSessionSummary,
  pauseOnboardingSession,
} from '../../services/configuredAssetsService';
import {
  getServiceChangeSet,
  listServiceChangeSets,
} from '../../services/serviceChangeSetService';
import {
  conversationMessages,
  sessionTitleStorageKey,
} from './onboardingModel';
import {
  resumeOnboardingSession,
  startOnboardingSession,
  type OnboardingLaunch,
} from './onboardingSessions';
import type { SessionListItem } from './OnboardingHistory';

type StartedSession = Awaited<ReturnType<typeof startOnboardingSession>>;
type ResumedSession = Awaited<ReturnType<typeof resumeOnboardingSession>>;

type LifecycleEvents = {
  onStarted: (prepared: StartedSession) => void;
  onResumed: (prepared: ResumedSession) => void;
  onSessionUpdated: (session: OnboardingSessionSummary) => void;
  onInterruptedRefresh: (
    history: ReturnType<typeof conversationMessages>,
  ) => void;
  onRuleAuthoringFinished: (entityName: string) => void;
};

export function useOnboardingLifecycle(
  launch: OnboardingLaunch | undefined,
  startImmediately: boolean,
  initialSessionId: string | undefined,
  events: LifecycleEvents,
) {
  const [sessions, setSessions] = useState<SessionListItem[]>([]);
  const [session, setSession] = useState<OnboardingSessionSummary | null>(null);
  const [showSessionHistory, setShowSessionHistory] =
    useState(!startImmediately);
  const [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [abandoningSession, setAbandoningSession] =
    useState<OnboardingSessionSummary | null>(null);
  const [abandonmentName, setAbandonmentName] = useState('');
  const [abandonmentError, setAbandonmentError] = useState<string | null>(null);
  const [abandoning, setAbandoning] = useState(false);
  const autoStartRequested = useRef(false);
  const latestEvents = useRef(events);
  const latestLaunch = useRef(launch);
  latestEvents.current = events;
  latestLaunch.current = launch;

  useEffect(() => {
    if (session || !showSessionHistory) return;
    let active = true;
    setBusy(true);
    void listOnboardingSessions()
      .then(async (result) => {
        const sets = await listServiceChangeSets().catch(() => null);
        const hydrated = await Promise.all(
          result.map(async (item) => {
            const matches =
              sets?.filter(
                (set) =>
                  set.sessionId === item.sessionId &&
                  set.status !== 'DISCARDED',
              ) || [];
            const savedTitle = sessionStorage
              .getItem(sessionTitleStorageKey(item.sessionId))
              ?.trim();
            const apiTitle = item.title?.trim();
            const isGenericTitle = (title?: string | null) =>
              !title || /^Onboarding session [0-9a-f-]{36}$/i.test(title);
            if (matches.length !== 1)
              return {
                ...item,
                ...(!isGenericTitle(apiTitle) || savedTitle
                  ? {
                      setTitle: !isGenericTitle(apiTitle)
                        ? apiTitle
                        : savedTitle,
                    }
                  : {}),
                setUnavailable: sets === null || matches.length > 1,
              };
            const linked = matches[0];
            try {
              const details = await getServiceChangeSet(
                linked.serviceChangeSetId,
              );
              const resourceTypes = details.data.items
                ?.filter(
                  (entry) =>
                    entry.type === 'RESOURCE_CONFIG' &&
                    entry.action !== 'DELETE',
                )
                .map((entry) => entry.key);
              return {
                ...item,
                serviceChangeSetId: linked.serviceChangeSetId,
                setTitle: !isGenericTitle(apiTitle)
                  ? apiTitle
                  : !isGenericTitle(linked.title)
                    ? linked.title
                    : savedTitle ||
                      (item.entityName
                        ? `${item.entityName} Onboarding Set`
                        : 'Onboarding set'),
                resourceTypes,
              };
            } catch {
              return {
                ...item,
                serviceChangeSetId: linked.serviceChangeSetId,
                setUnavailable: true,
              };
            }
          }),
        );
        if (active) {
          setSessions(hydrated);
          setError(null);
        }
      })
      .catch((failure: unknown) => {
        if (active)
          setError(
            failure instanceof Error
              ? failure.message
              : 'Unable to load onboarding sessions.',
          );
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [session, attempt, showSessionHistory]);

  const start = useCallback(async (): Promise<string | null> => {
    setBusy(true);
    setError(null);
    try {
      const prepared = await startOnboardingSession(latestLaunch.current);
      setSession(prepared.session);
      setShowSessionHistory(false);
      setComplete(false);
      setSessionError(null);
      latestEvents.current.onStarted(prepared);
      return prepared.session.sessionId;
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Unable to create onboarding session.',
      );
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

  const resume = useCallback(async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      const prepared = await resumeOnboardingSession(id);
      setSession(prepared.session);
      setShowSessionHistory(false);
      setComplete(prepared.session.status === 'COMPLETED');
      setSessionError(null);
      latestEvents.current.onResumed(prepared);
    } catch (failure) {
      if (
        failure instanceof Error &&
        /404|no longer available/i.test(failure.message)
      )
        setError('This session is no longer available.');
      else
        setError(
          failure instanceof Error
            ? failure.message
            : 'Unable to resume session.',
        );
    } finally {
      setBusy(false);
    }
  }, []);

  const adoptSession = useCallback((updated: OnboardingSessionSummary) => {
    setSession(updated);
    setComplete(updated.status === 'COMPLETED');
    latestEvents.current.onSessionUpdated(updated);
  }, []);

  const refreshSessionState = useCallback(
    async (id: string) => {
      try {
        adoptSession(await getOnboardingSession(id));
      } catch {
        // Phase events are advisory; the turn's refresh reports actionable failures.
      }
    },
    [adoptSession],
  );

  const refreshSessionAfterTurn = useCallback(
    async (id: string | undefined, incomplete = false) => {
      if (!id) return;
      try {
        adoptSession(await getOnboardingSession(id));
      } catch (failure) {
        setError(
          failure instanceof Error
            ? `${incomplete ? 'The turn ended' : 'Message completed'}, but session state could not be refreshed: ${failure.message}`
            : `${incomplete ? 'The turn ended' : 'Message completed'}, but session state could not be refreshed.`,
        );
      }
    },
    [adoptSession],
  );

  const refreshInterruptedSession = useCallback(async () => {
    const id = session?.sessionId;
    if (!id) return;
    setBusy(true);
    try {
      const refreshed = await getOnboardingSession(id);
      adoptSession(refreshed);
      latestEvents.current.onInterruptedRefresh(
        conversationMessages(refreshed),
      );
      setSessionError(
        'Session refreshed. The server may still be working; check the conversation and onboarding set before sending another request.',
      );
    } catch (failure) {
      setSessionError(
        `Unable to refresh the session: ${failure instanceof Error ? failure.message : 'Request failed.'} The server may still be working.`,
      );
    } finally {
      setBusy(false);
    }
  }, [adoptSession, session?.sessionId]);

  const pause = useCallback(async () => {
    const id = session?.sessionId;
    if (!id) return;
    setBusy(true);
    try {
      await pauseOnboardingSession(id);
      sessionStorage.removeItem('service-onboarding-session');
      setSession(null);
      setShowSessionHistory(true);
      setComplete(false);
      setNotice('Session paused. Resume any time from My Sessions.');
      setAttempt((value) => value + 1);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Unable to pause this session.',
      );
    } finally {
      setBusy(false);
    }
  }, [session?.sessionId]);

  const finishRuleAuthoring = useCallback(async () => {
    const id = session?.sessionId;
    if (!id) return;
    setBusy(true);
    try {
      await pauseOnboardingSession(id);
      sessionStorage.removeItem('service-onboarding-session');
      sessionStorage.removeItem(`service-onboarding-context:${id}`);
      latestEvents.current.onRuleAuthoringFinished(
        session?.entityName || latestLaunch.current?.entityName || '',
      );
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Unable to finish this rule-authoring session.',
      );
    } finally {
      setBusy(false);
    }
  }, [session?.entityName, session?.sessionId]);

  const requestAbandon = useCallback((item: OnboardingSessionSummary) => {
    setAbandoningSession(item);
    setAbandonmentName('');
    setAbandonmentError(null);
  }, []);

  const cancelAbandon = useCallback(() => {
    if (!abandoning) setAbandoningSession(null);
  }, [abandoning]);

  const confirmAbandon = useCallback(async () => {
    if (!abandoningSession) return;
    const targetName =
      abandoningSession.entityName?.trim() || abandoningSession.sessionId;
    if (
      abandonmentName.trim().toLocaleLowerCase() !==
      targetName.toLocaleLowerCase()
    )
      return;
    setAbandoning(true);
    setAbandonmentError(null);
    try {
      await abandonOnboardingSession(abandoningSession.sessionId);
      sessionStorage.removeItem(
        sessionTitleStorageKey(abandoningSession.sessionId),
      );
      sessionStorage.removeItem(
        `service-onboarding-context:${abandoningSession.sessionId}`,
      );
      if (
        sessionStorage.getItem('service-onboarding-session') ===
        abandoningSession.sessionId
      )
        sessionStorage.removeItem('service-onboarding-session');
      setAbandoningSession(null);
      setAttempt((value) => value + 1);
    } catch (failure) {
      setAbandonmentError(
        failure instanceof Error
          ? failure.message
          : 'Unable to abandon session.',
      );
    } finally {
      setAbandoning(false);
    }
  }, [abandoningSession, abandonmentName]);

  const showNewSession = useCallback(() => {
    setShowSessionHistory(false);
    setError(null);
    setNotice(null);
  }, []);

  const releaseCompletedSession = useCallback(
    (clearSession: boolean, showHistory: boolean) => {
      sessionStorage.removeItem('service-onboarding-session');
      if (clearSession) setSession(null);
      if (showHistory) {
        setShowSessionHistory(true);
        setAttempt((value) => value + 1);
      }
    },
    [],
  );

  const clearTurnErrors = useCallback(() => {
    setSessionError(null);
    setError(null);
  }, []);
  const reportConnectionError = useCallback((message: string | null) => {
    setError(message);
  }, []);
  const reportSessionError = useCallback((message: string | null) => {
    setSessionError(message);
  }, []);
  const retryHistory = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  useEffect(() => {
    if (!startImmediately || autoStartRequested.current) return;
    autoStartRequested.current = true;
    void start();
  }, [startImmediately, start]);

  useEffect(() => {
    if (!initialSessionId || autoStartRequested.current) return;
    autoStartRequested.current = true;
    void resume(initialSessionId);
  }, [initialSessionId, resume]);

  return {
    sessions,
    session,
    sessionId: session?.sessionId,
    showSessionHistory,
    busy,
    complete,
    error,
    sessionError,
    notice,
    abandoningSession,
    abandonmentName,
    abandonmentError,
    abandoning,
    start,
    resume,
    refreshSessionState,
    refreshSessionAfterTurn,
    refreshInterruptedSession,
    pause,
    finishRuleAuthoring,
    requestAbandon,
    cancelAbandon,
    setAbandonmentName,
    confirmAbandon,
    showNewSession,
    releaseCompletedSession,
    clearTurnErrors,
    reportConnectionError,
    reportSessionError,
    retryHistory,
  };
}
