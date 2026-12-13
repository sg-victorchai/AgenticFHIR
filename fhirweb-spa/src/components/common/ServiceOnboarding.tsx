import { useEffect, useRef, useState } from 'react';
import AiBrandIcon from './AiBrandIcon';
import { draftStageEvidence } from './OnboardingResourceProgress';
import DataSourcePanel from './DataSourcePanel';
import OnboardingTranscript from '../service-builder/OnboardingTranscript';
import OnboardingPhaseNavigation from '../service-builder/OnboardingPhaseNavigation';
import OnboardingCompletion from '../service-builder/OnboardingCompletion';
import OnboardingComposer from '../service-builder/OnboardingComposer';
import OnboardingHistory, {
  type SessionListItem,
} from '../service-builder/OnboardingHistory';
import {
  abandonOnboardingSession,
  getOnboardingSession,
  listOnboardingSessions,
  OnboardingSessionSummary,
  pauseOnboardingSession,
} from '../../services/configuredAssetsService';
import {
  getServiceChangeSet,
  listServiceChangeSets,
} from '../../services/serviceChangeSetService';
import {
  type ChatMessage,
  sessionTitleStorageKey,
  phases,
  storageSkill,
  ruleSkill,
  defaultSkill,
  reconcileSkillPhases,
  reconcilePhases,
  greetingForVariant,
  tokenBadges,
  completionChanges,
  toolProgressText,
  conversationMessages,
} from '../service-builder/onboardingModel';
import { useOnboardingConnection } from '../service-builder/useOnboardingConnection';
import { useOnboardingTurn } from '../service-builder/useOnboardingTurn';
import {
  startOnboardingSession,
  resumeOnboardingSession,
  type OnboardingLaunch,
} from '../service-builder/onboardingSessions';

export default function ServiceOnboarding({
  onBack,
  onViewAsset,
  onAddBusinessRules,
  onBackToAsset,
  onStartAnotherUpdate,
  onOpenChangeSet,
  launch,
  startImmediately = false,
  initialSessionId,
}: {
  onBack: () => void;
  onViewAsset: (resourceType: string) => void;
  onAddBusinessRules: (resourceType: string) => void;
  onBackToAsset: (resourceType: string, section?: 'storage' | 'rules') => void;
  onStartAnotherUpdate: (resourceType: string) => void;
  onOpenChangeSet: (
    id: string,
    section?: 'test-data' | 'tests' | 'review',
  ) => void;
  launch?: OnboardingLaunch;
  startImmediately?: boolean;
  initialSessionId?: string;
}) {
  const [sessions, setSessions] = useState<SessionListItem[]>([]);
  const [session, setSession] = useState<OnboardingSessionSummary | null>(null);
  const [draftEvidence, setDraftEvidence] = useState<ReturnType<
    typeof draftStageEvidence
  > | null>(null);
  const [showSessionHistory, setShowSessionHistory] =
    useState(!startImmediately);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [composerHeight, setComposerHeight] = useState(112);
  const [phase, setPhase] = useState(1);
  const [selectedStage, setSelectedStage] = useState<number | null>(null);
  const [complete, setComplete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [abandoningSession, setAbandoningSession] =
    useState<OnboardingSessionSummary | null>(null);
  const [abandonmentName, setAbandonmentName] = useState('');
  const [abandonmentError, setAbandonmentError] = useState<string | null>(null);
  const [abandoning, setAbandoning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [badges, setBadges] = useState<string[]>([]);
  const [turnText, setTurnText] = useState('');
  const transcriptRef = useRef<HTMLDivElement>(null);
  const followTranscript = useRef(true);
  const autoStartRequested = useRef(false);
  const sessionId = session?.sessionId;
  const streaming = useOnboardingConnection(
    sessionId,
    complete,
    setError,
    setSessionError,
  );
  const entrySkill = session?.entrySkill || launch?.entrySkill || '';
  const storedContext = sessionId
    ? sessionStorage.getItem(`service-onboarding-context:${sessionId}`)
    : null;
  const context =
    launch?.context ||
    storedContext ||
    (entrySkill === storageSkill
      ? 'storage'
      : entrySkill === ruleSkill
        ? 'rule'
        : entrySkill && entrySkill !== defaultSkill
          ? 'reconcile'
          : 'new');
  const isStorage = context === 'storage' || entrySkill === storageSkill;
  const isRuleAuthoring = context === 'rule' || entrySkill === ruleSkill;
  const isReconcile = context === 'reconcile';
  const activeReconcilePhase =
    launch?.phase || reconcileSkillPhases[entrySkill] || phase;
  const { sending, slowTurn, streamTurn, stopTurn } = useOnboardingTurn(
    sessionId,
    isStorage,
    {
      onStart: () => {
        setSessionError(null);
        setError(null);
        setBadges([]);
        setTurnText('');
      },
      onToken: (text) => {
        const detectedBadges = tokenBadges(text, context);
        if (detectedBadges.length)
          setBadges((current) => [...new Set([...current, ...detectedBadges])]);
        setTurnText(text);
        setMessages((current) => [
          ...current,
          { role: 'assistant', content: text },
        ]);
      },
      onPhase: (id) => {
        void getOnboardingSession(id)
          .then((updated) => {
            setSession(updated);
            setPhase(updated.currentPhase || 1);
          })
          .catch(() => undefined);
      },
      onRefresh: (id, incomplete) => {
        void refreshSessionAfterTurn(id, incomplete);
      },
      onError: setSessionError,
    },
  );

  useEffect(() => {
    let active = true;
    setDraftEvidence(null);
    if (session?.serviceChangeSetId) {
      void getServiceChangeSet(session.serviceChangeSetId)
        .then(({ data }) => {
          if (active) setDraftEvidence(draftStageEvidence(data.items || []));
        })
        .catch(() => undefined);
    }
    return () => {
      active = false;
    };
  }, [session]);

  useEffect(() => {
    const transcript = transcriptRef.current;
    if (transcript && followTranscript.current)
      transcript.scrollTop = transcript.scrollHeight;
  }, [messages, sending]);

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

  const start = async (): Promise<string | null> => {
    setBusy(true);
    setError(null);
    try {
      const prepared = await startOnboardingSession(launch);
      setSession(prepared.session);
      setShowSessionHistory(false);
      setMessages([]);
      setPhase(prepared.phase);
      setComplete(false);
      setSessionError(null);
      setBadges([]);
      setTurnText('');
      setMessages([
        {
          role: 'assistant',
          content: prepared.greeting,
        },
      ]);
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
  };

  useEffect(() => {
    if (!startImmediately || autoStartRequested.current) return;
    autoStartRequested.current = true;
    void start();
  }, [startImmediately]);

  const resume = async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      const prepared = await resumeOnboardingSession(id);
      setSession(prepared.session);
      setShowSessionHistory(false);
      setMessages(prepared.messages);
      setPhase(prepared.session.currentPhase || 1);
      setComplete(prepared.session.status === 'COMPLETED');
      setBadges([]);
      setTurnText('');
      setSessionError(null);
      setLastDraft(id);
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
  };

  const setLastDraft = (id: string) => {
    setDraft(localStorage.getItem(`service-onboarding-draft:${id}`) || '');
  };

  useEffect(() => {
    if (!initialSessionId || autoStartRequested.current) return;
    autoStartRequested.current = true;
    void resume(initialSessionId);
  }, [initialSessionId]);

  const refreshSessionAfterTurn = async (
    targetSessionId = sessionId,
    incomplete = false,
  ) => {
    if (!targetSessionId) return;
    try {
      const refreshed = await getOnboardingSession(targetSessionId);
      setSession(refreshed);
      setPhase(refreshed.currentPhase || 1);
      setComplete(refreshed.status === 'COMPLETED');
    } catch (failure) {
      setError(
        failure instanceof Error
          ? `${incomplete ? 'The turn ended' : 'Message completed'}, but session state could not be refreshed: ${failure.message}`
          : `${incomplete ? 'The turn ended' : 'Message completed'}, but session state could not be refreshed.`,
      );
    }
  };

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    const content = draft.trim();
    if (!content || sending || busy) return;
    const activeSessionId = sessionId || (await start());
    if (!activeSessionId) return;
    setDraft('');
    localStorage.removeItem(`service-onboarding-draft:${activeSessionId}`);
    setMessages((current) => [...current, { role: 'user', content }]);
    await streamTurn(content, activeSessionId);
  };

  const refreshInterruptedTurn = async () => {
    if (!sessionId) return;
    setBusy(true);
    try {
      const refreshed = await getOnboardingSession(sessionId);
      const history = conversationMessages(refreshed);
      setSession(refreshed);
      setPhase(refreshed.currentPhase || 1);
      setComplete(refreshed.status === 'COMPLETED');
      setMessages((current) => {
        const lastUser = [...current]
          .reverse()
          .find((entry) => entry.role === 'user');
        if (!lastUser) return current;
        const historyIndex = history
          .map(
            (entry) =>
              entry.role === 'user' && entry.content === lastUser.content,
          )
          .lastIndexOf(true);
        if (historyIndex < 0) return current;
        const currentIndex = current.lastIndexOf(lastUser);
        const existing = current.slice(currentIndex + 1);
        const missing = history
          .slice(historyIndex + 1)
          .filter(
            (entry) =>
              entry.role === 'assistant' &&
              !existing.some(
                (saved) =>
                  saved.role === 'assistant' && saved.content === entry.content,
              ),
          );
        return [...current, ...missing];
      });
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
  };

  const pause = async () => {
    if (!sessionId) return;
    setBusy(true);
    try {
      await pauseOnboardingSession(sessionId);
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
  };

  const finishRuleAuthoring = async () => {
    if (!sessionId) return;
    setBusy(true);
    try {
      await pauseOnboardingSession(sessionId);
      sessionStorage.removeItem('service-onboarding-session');
      sessionStorage.removeItem(`service-onboarding-context:${sessionId}`);
      onAddBusinessRules(session?.entityName || launch?.entityName || '');
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Unable to finish this rule-authoring session.',
      );
    } finally {
      setBusy(false);
    }
  };

  const requestAbandon = (item: OnboardingSessionSummary) => {
    setAbandoningSession(item);
    setAbandonmentName('');
    setAbandonmentError(null);
  };

  const abandon = async () => {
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
  };

  if (session || !showSessionHistory) {
    const resourceType = session?.entityName || launch?.entityName || '';
    const sessionTitle = isStorage
      ? 'Configure Data Source'
      : isRuleAuthoring
        ? 'Author Business Rules'
        : isReconcile
          ? `Update ${resourceType || 'Service Asset'}`
          : 'AI-assisted Setup';
    const phaseItems = isReconcile
      ? reconcilePhases
      : phases.map((label, index) => ({ skill: '', label, phase: index + 1 }));
    const completionList = completionChanges(turnText);
    const visibleMessages = messages.length
      ? messages
      : [
          {
            role: 'assistant' as const,
            content: greetingForVariant(context, resourceType, launch?.phase),
          },
        ];
    return (
      <section className="w-full min-w-0">
        <header className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-cyan-100 pb-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <AiBrandIcon size="large" />
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-cyan-800">
                {isStorage
                  ? `Stage 3${isReconcile ? ' · Reconcile' : ''}`
                  : isRuleAuthoring
                    ? 'AI-Assisted Authoring'
                    : isReconcile
                      ? 'AI-Assisted Reconcile'
                      : 'New Service Asset · AI Assisted'}
              </p>
              <h2 className="break-words text-xl font-semibold text-slate-900">
                {sessionTitle}
              </h2>
              {resourceType && (
                <p className="mt-0.5 text-xs text-slate-500">
                  Configuring {resourceType}
                </p>
              )}
            </div>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <div
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium ${streaming || !session ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-800'}`}
              role="status"
              aria-live="polite"
            >
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${streaming || !session ? 'bg-emerald-500' : 'bg-amber-500'}`}
              />
              AI guide{' '}
              {streaming ? 'connected' : session ? 'connecting' : 'ready'}
            </div>
            {session &&
              (isRuleAuthoring ? (
                <button
                  type="button"
                  disabled={busy || sending}
                  onClick={() => void finishRuleAuthoring()}
                  className="rounded border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Done
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy || sending}
                  onClick={() => void pause()}
                  className="rounded border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Pause
                </button>
              ))}
            <button
              type="button"
              onClick={onBack}
              className="rounded border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Back to Service Assets
            </button>
          </div>
        </header>
        {isRuleAuthoring ? null : (
          <OnboardingPhaseNavigation
            items={phaseItems}
            session={session}
            draftEvidence={draftEvidence}
            updatingPhase={isReconcile ? activeReconcilePhase : null}
            onSelectStage={(number) => {
              if (number === 3) setSelectedStage(3);
              else if (session?.serviceChangeSetId && number >= 6)
                onOpenChangeSet(
                  session.serviceChangeSetId,
                  number === 6
                    ? 'test-data'
                    : number === 7
                      ? 'tests'
                      : 'review',
                );
            }}
          />
        )}
        {error && (
          <p role="status" className="mb-3 text-xs text-amber-800">
            {error}
          </p>
        )}
        <div
          ref={transcriptRef}
          onScroll={(event) => {
            const element = event.currentTarget;
            followTranscript.current =
              element.scrollHeight - element.scrollTop - element.clientHeight <
              40;
          }}
          className="mb-3 max-h-[60vh] min-h-48 space-y-2 overflow-auto border-y border-slate-200 py-3"
          aria-live="polite"
        >
          <OnboardingTranscript messages={visibleMessages} sending={sending} />
          {badges.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {badges.map((badge) => (
                <span
                  key={badge}
                  className={`rounded px-2 py-1 text-xs font-medium ${badge.startsWith('⚠') ? 'bg-amber-50 text-amber-900' : badge.startsWith('✓') ? 'bg-emerald-50 text-emerald-800' : 'bg-cyan-50 text-cyan-900'}`}
                >
                  {badge}
                </span>
              ))}
            </div>
          )}
          {session && !streaming && !complete && (
            <p className="text-xs text-amber-700">
              {error ? 'Reconnecting…' : 'Connecting to onboarding session…'}
            </p>
          )}
        </div>
        {sessionError && (
          <div
            role="alert"
            className="mb-3 border-l-4 border-amber-500 bg-amber-50 p-3 text-sm text-amber-900"
          >
            {sessionError}{' '}
            <button
              type="button"
              disabled={sending || busy}
              onClick={() => void refreshInterruptedTurn()}
              className="ml-2 underline"
            >
              Refresh session
            </button>
          </div>
        )}
        {sessionError &&
          (session?.lastToolSuccess || session?.lastToolError) && (
            <section
              aria-label="Saved tool progress"
              className="mb-3 border-l-4 border-slate-300 bg-slate-50 p-3 text-sm text-slate-800"
            >
              <h3 className="font-semibold">Saved tool progress</h3>
              {session.lastToolSuccess && (
                <p className="break-words">
                  Last successful tool:{' '}
                  {toolProgressText(session.lastToolSuccess)}
                </p>
              )}
              {session.lastToolError && (
                <p className="whitespace-pre-wrap break-words">
                  Last tool error: {toolProgressText(session.lastToolError)}
                </p>
              )}
            </section>
          )}
        {slowTurn && sending && (
          <p role="status" className="mb-3 text-sm text-amber-800">
            The AI is still working. Please wait for this turn to finish.{' '}
            <button type="button" className="underline" onClick={stopTurn}>
              Stop waiting
            </button>
          </p>
        )}
        {session?.serviceChangeSetId && (
          <p className="mb-3 text-xs text-slate-600">
            Draft in service change set · changes remain in the sandbox until
            promotion.{' '}
            <button
              type="button"
              className="font-semibold text-cyan-800 underline"
              onClick={() => onOpenChangeSet(session.serviceChangeSetId!)}
            >
              Open change set
            </button>
          </p>
        )}
        {(isStorage || selectedStage === 3) &&
          resourceType &&
          session?.serviceChangeSetId && (
            <section className="mb-4 border-y border-slate-200 py-3">
              <h3 className="mb-3 font-semibold">Data Source</h3>
              <DataSourcePanel
                resourceType={resourceType}
                changeSetId={session.serviceChangeSetId}
              />
            </section>
          )}
        {complete ? (
          <OnboardingCompletion
            resourceType={resourceType}
            variant={isStorage ? 'storage' : isReconcile ? 'reconcile' : 'new'}
            phase={activeReconcilePhase}
            alreadyCurrent={badges.includes('✓ Already up to date')}
            changes={completionList}
            onAction={(intent) => {
              sessionStorage.removeItem('service-onboarding-session');
              if (!isStorage && !isReconcile) setSession(null);
              if (intent === 'back-to-storage')
                onBackToAsset(resourceType, 'storage');
              else if (intent === 'view-asset') onViewAsset(resourceType);
              else if (intent === 'start-update')
                onStartAnotherUpdate(resourceType);
              else if (intent === 'add-rules') onAddBusinessRules(resourceType);
              else {
                setShowSessionHistory(true);
                setAttempt((value) => value + 1);
              }
            }}
          />
        ) : (
          <OnboardingComposer
            draft={draft}
            height={composerHeight}
            busy={busy}
            sending={sending}
            onSend={send}
            onResize={(height) => setComposerHeight(height)}
            onDraft={(message) => {
              setDraft(message);
              if (sessionId)
                sessionStorage.setItem(
                  `service-onboarding-draft:${sessionId}`,
                  message,
                );
            }}
          />
        )}
      </section>
    );
  }

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-cyan-800">
            Onboarding Session History
          </p>
          <h2 className="text-xl font-semibold text-slate-900">My Sessions</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onBack}
            className="rounded border border-cyan-700 bg-cyan-50 px-3 py-2 text-sm font-semibold text-cyan-900 hover:bg-cyan-100 focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:ring-offset-2"
          >
            Back to Service Assets
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setShowSessionHistory(false);
              setMessages([]);
              setDraft('');
              setError(null);
              setNotice(null);
            }}
            className="rounded bg-cyan-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            + New Service Asset
          </button>
        </div>
      </div>
      {error && (
        <div
          role="alert"
          className="mb-3 border-l-4 border-rose-400 bg-rose-50 p-3 text-sm text-rose-800"
        >
          {error}{' '}
          <button
            type="button"
            onClick={() => setAttempt((value) => value + 1)}
            className="underline"
          >
            Retry
          </button>
        </div>
      )}
      {notice && (
        <p
          role="status"
          className="mb-3 border-l-4 border-emerald-500 bg-emerald-50 p-3 text-sm text-emerald-900"
        >
          {notice}
        </p>
      )}
      <OnboardingHistory
        sessions={sessions}
        busy={busy}
        onAction={({ action, session: item }) => {
          if (action === 'open-set' && item.serviceChangeSetId)
            onOpenChangeSet(item.serviceChangeSetId);
          else if (action === 'view-asset') onViewAsset(item.entityName || '');
          else if (action === 'resume') void resume(item.sessionId);
          else if (action === 'abandon') requestAbandon(item);
        }}
      />
      {abandoningSession && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !abandoning)
              setAbandoningSession(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="onboarding-abandon-title"
            className="w-full max-w-xl rounded-2xl bg-white p-5 shadow-2xl"
          >
            <header className="mb-4 flex items-center justify-between gap-4">
              <h2
                id="onboarding-abandon-title"
                className="text-base font-semibold text-slate-900"
              >
                Abandon this onboarding session?
              </h2>
              <button
                type="button"
                aria-label="Close confirmation"
                disabled={abandoning}
                onClick={() => setAbandoningSession(null)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-50"
              >
                ×
              </button>
            </header>
            <div className="space-y-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="break-words text-sm font-semibold text-slate-900">
                  {abandoningSession.entityName || 'Untitled'}
                </p>
                <p className="mt-1 break-all font-mono text-xs text-slate-600">
                  {abandoningSession.sessionId}
                </p>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-900">
                <p className="font-semibold">
                  Please confirm that you intend to abandon this session.
                </p>
                <p className="mt-2">
                  It will be marked abandoned and removed from your session
                  list. Any assets already created remain active.
                </p>
              </div>
              <label className="block text-sm font-medium text-slate-700">
                Type{' '}
                <span className="break-all font-semibold">
                  {abandoningSession.entityName?.trim() ||
                    abandoningSession.sessionId}
                </span>{' '}
                to confirm abandonment
                <input
                  type="text"
                  aria-label="Type session name to confirm"
                  value={abandonmentName}
                  onChange={(event) => setAbandonmentName(event.target.value)}
                  disabled={abandoning}
                  autoComplete="off"
                  spellCheck={false}
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100"
                />
              </label>
              {abandonmentError && (
                <p
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
                >
                  {abandonmentError}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  autoFocus
                  disabled={abandoning}
                  onClick={() => setAbandoningSession(null)}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    abandoning ||
                    abandonmentName.trim().toLocaleLowerCase() !==
                      (
                        abandoningSession.entityName?.trim() ||
                        abandoningSession.sessionId
                      ).toLocaleLowerCase()
                  }
                  onClick={() => void abandon()}
                  className="rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {abandoning ? 'Abandoning...' : 'Yes, abandon this session'}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
