import { PlatformAssets } from './PlatformAssets';
import {
  buildScenarioRequest,
  revisedScenarioDraft,
} from './scenarioModel';
import { ScenarioEditor } from './ScenarioEditor';
import { useScenarioDraft } from './useScenarioDraft';
import { useAgentEvaluation } from './useAgentEvaluation';
import { AuthoringWorkspace } from './AuthoringWorkspace';
import { useAgentAuthoring } from './useAgentAuthoring';
import {
  Icon,
  Button,
  StatusBadge,
  LifecycleProgress,
} from './ui';
import { PersonaDrawer } from './PersonaDrawer';
export { PersonaDrawer } from './PersonaDrawer';
export { LifecycleProgress } from './ui';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  sessionDisplayName,
  abandonmentTargetName,
  matchesAbandonmentName,
  editableSession,
  dateTime,
} from './helpers';
export {
  qualityScoreToPercent,
  sessionDisplayName,
  scenarioSeedGroups,
} from './helpers';
import ConfirmationDialog from '../common/ConfirmationDialog';
import PreviousEvalData from './PreviousEvalData';
import SeededResourceBrowser from './SeededResourceBrowser';
import {
  expectedWriteTypesFromBundle,
  newScenarioScoring,
} from './ScenarioScoringEditor';
import SavedScenarioPicker, {
  ScenarioBlueprint,
} from './SavedScenarioPicker';
import { newCohortGroup } from './EvaluationCohortEditor';
import TenantTerminologyPage from './TenantTerminologyPage';
import {
  agentBuilderService,
  AuthoringSession,
  LifecycleAction,
  SessionReviewAction,
  PersonaDetail,
  PersonaSummary,
  ScenarioDetail,
} from '../../services/agentBuilderService';

const TENANT_ID = import.meta.env.VITE_TENANT_ID || 'default';
type View =
  | 'marketplace'
  | 'authoring'
  | 'evaluations'
  | 'terminology'
  | 'admin';
type Toast = { kind: 'success' | 'error'; text: string } | null;
type ConfirmationRequest = {
  title: string;
  message: string;
  confirmLabel: string;
  tone?: 'primary' | 'danger';
  onConfirm: () => void | Promise<void>;
};

const AgentBuilderPage: React.FC = () => {
  const navigate = useNavigate();
  const [view, setView] = useState<View>('marketplace');
  const [source, setSource] = useState<'all' | 'platform' | 'portal'>('all');
  const [personas, setPersonas] = useState<PersonaSummary[]>([]);
  const [mine, setMine] = useState<PersonaSummary[]>([]);
  const [sessions, setSessions] = useState<AuthoringSession[]>([]);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<PersonaSummary | null>(null);
  const [detail, setDetail] = useState<PersonaDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [toast, setToast] = useState<Toast>(null);
  const [busy, setBusy] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [personaType, setPersonaType] = useState<'AGENT' | 'DATA_PIPELINE'>(
    'AGENT',
  );
  const [authoringMode, setAuthoringMode] = useState<
    'FROM_SCRATCH' | 'ADAPT_FROM'
  >('FROM_SCRATCH');
  const [sourcePersonaId, setSourcePersonaId] = useState('');
  const [sourcePersonaVersion, setSourcePersonaVersion] = useState('');
  const [personaDescription, setPersonaDescription] = useState('');
  const [rejectSession, setRejectSession] = useState<AuthoringSession | null>(
    null,
  );
  const [rejectReason, setRejectReason] = useState('');
  const [retiringPersona, setRetiringPersona] = useState<PersonaSummary | null>(
    null,
  );
  const [retirementName, setRetirementName] = useState('');
  const [abandoningSession, setAbandoningSession] =
    useState<AuthoringSession | null>(null);
  const [abandonmentName, setAbandonmentName] = useState('');
  const [abandonmentError, setAbandonmentError] = useState<string | null>(null);
  const [lifecycleError, setLifecycleError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<ConfirmationRequest | null>(
    null,
  );
  const [activationWarning, setActivationWarning] = useState<string | null>(
    null,
  );
  const authoring = useAgentAuthoring({
    busy,
    onBusyChange: setBusy,
    onNotify: (kind, text) => notify(kind, text),
    onRefreshWorkspace: () => loadWorkspace(),
    onOpen: () => {
      setShowCreate(false);
      setView('authoring');
    },
  });
  const {
    sessionId,
    activeSession,
    conversationModels,
    modelsError,
    chosenModelId,
    chatBusy,
  } = authoring.state;
  const { resumeSession, viewSessionHistory } = authoring;
  const startSession = async () => {
    const started = await authoring.startSession({
      personaType,
      authoringMode,
      description: personaDescription,
      ...(authoringMode === 'ADAPT_FROM'
        ? { sourcePersonaId, sourcePersonaVersion }
        : {}),
    });
    if (started) setPersonaDescription('');
  };
  const [evaluationTarget, setEvaluationTarget] =
    useState<PersonaSummary | null>(null);
  const [evaluationDetail, setEvaluationDetail] =
    useState<PersonaDetail | null>(null);
  const [evaluationDetailError, setEvaluationDetailError] = useState<
    string | null
  >(null);
  const evaluation = useAgentEvaluation({
    evaluationTarget,
    tenantId: TENANT_ID,
    busy,
    onBusyChange: setBusy,
    onNotify: (kind, text) => notify(kind, text),
    onScenarioCreated: () => {
      scenarioDraft.markChanged(false);
      removeScenarioRecovery();
    },
    onOpen: () => setView('evaluations'),
  });
  const {
    seedJob,
    evalRun,
    evalRuns,
    scenarioId,
    savedScenario,
    scenarioError,
    scenarioLoading,
  } = evaluation.state;
  const { refreshEvalRuns, seedSavedScenario, submitEvaluation } = evaluation;
  const scenarioDraft = useScenarioDraft(
    evaluationTarget,
    scenarioId,
    TENANT_ID,
  );
  const {
    recoveredDraft,
    pendingDraftAction,
    hasUnsavedScenario,
    showScenarioDraft,
    guardScenarioAction,
    removeScenarioRecovery,
  } = scenarioDraft;
  const [resourceBrowseTarget, setResourceBrowseTarget] = useState<{
    seedJobId: string;
    resourceType: string;
  } | null>(null);
  const notify = (kind: 'success' | 'error', text: string) =>
    setToast({ kind, text });
  const loadWorkspace = useCallback(async () => {
    try {
      const [allPersonas, ownPersonas, ownSessions] = await Promise.all([
        agentBuilderService.listPersonas('all'),
        agentBuilderService.listMine(),
        agentBuilderService.listSessions(),
      ]);
      const personaByVersion = new Map<string, PersonaSummary>();
      [...allPersonas, ...ownPersonas].forEach((persona) => {
        personaByVersion.set(
          `${persona.personaId}\u0000${persona.version}`,
          persona,
        );
      });
      setPersonas([...personaByVersion.values()]);
      setMine(ownPersonas);
      setSessions(
        ownSessions.filter((session) => session.status !== 'ABANDONED'),
      );
    } catch (error) {
      notify(
        'error',
        error instanceof Error
          ? error.message
          : 'Unable to load AgentBuilder workspace.',
      );
    }
  }, []);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);
  useEffect(() => {
    let active = true;
    const restoringDraft = scenarioDraft.consumeRestore();
    setEvaluationDetail(null);
    if (!restoringDraft)
      scenarioDraft.update({ scenarioScoring: newScenarioScoring() });
    setEvaluationDetailError(null);
    evaluation.resetScenarioSelection();
    if (evaluationTarget) {
      void agentBuilderService
        .getPersona(evaluationTarget.personaId, evaluationTarget.version)
        .then(
          (persona) => {
            if (!active) return;
            setEvaluationDetail(persona);
            if (!restoringDraft)
              scenarioDraft.update({
                testSettings: Object.fromEntries(
                  (persona.params ?? [])
                    .filter((param) => param.default !== undefined)
                    .map((param) => [param.id, param.default]),
                ),
              });
          },
          (error: unknown) => {
            if (active)
              setEvaluationDetailError(
                error instanceof Error
                  ? error.message
                  : 'Unable to load test settings.',
              );
          },
        );
    }
    return () => {
      active = false;
    };
  }, [evaluationTarget?.personaId, evaluationTarget?.version]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const visiblePersonas = useMemo(
    () =>
      personas.filter((persona) => {
        const matchesSource =
          source === 'all' || persona.authoringSource === source;
        const text =
          `${persona.name} ${persona.personaId} ${persona.description ?? ''}`.toLowerCase();
        return matchesSource && text.includes(query.toLowerCase());
      }),
    [personas, query, source],
  );

  const inProgressCount = sessions.filter((session) =>
    editableSession(session.status),
  ).length;

  const openPersona = async (persona: PersonaSummary) => {
    setSelected(persona);
    setDetail(null);
    setDetailLoading(true);
    try {
      setDetail(
        await agentBuilderService.getPersona(
          persona.personaId,
          persona.version,
        ),
      );
    } catch (error) {
      notify(
        'error',
        error instanceof Error
          ? error.message
          : 'Unable to load persona details.',
      );
    } finally {
      setDetailLoading(false);
    }
  };

  const abandonSession = async (id: string, confirmed = false) => {
    if (!confirmed) {
      const session = sessions.find((item) => item.session_id === id);
      if (!session) return;
      setAbandonmentName('');
      setAbandonmentError(null);
      setAbandoningSession(session);
      return;
    }
    if (
      busy ||
      abandoningSession?.session_id !== id ||
      !matchesAbandonmentName(abandonmentName, abandoningSession)
    )
      return;
    setBusy(true);
    setAbandonmentError(null);
    try {
      await agentBuilderService.abandonSession(id);
      setAbandoningSession(null);
      authoring.abandonActiveSession(id);
      notify('success', 'Authoring session abandoned.');
      await loadWorkspace();
    } catch (error) {
      setAbandonmentError(
        error instanceof Error ? error.message : 'Unable to abandon session.',
      );
    } finally {
      setBusy(false);
    }
  };

  const reviewAuthoringSession = async (
    session: AuthoringSession,
    action: SessionReviewAction,
    reason?: string,
  ) => {
    setBusy(true);
    setLifecycleError(null);
    try {
      const result = await agentBuilderService.reviewSession(
        session.session_id,
        action,
        reason,
      );
      await loadWorkspace();
      const updated = await agentBuilderService.getSession(session.session_id);
      if (sessionId === updated.session_id) {
        authoring.acceptSession(updated);
      }
      setRejectSession(null);
      if (action === 'reject') await resumeSession(updated);
      if (action === 'quality-approve' && result.personaId && result.version) {
        const persona = await agentBuilderService.getPersona(
          result.personaId,
          result.version,
        );
        setEvaluationTarget(persona);
        evaluation.resetSandbox();
        scenarioDraft.update({ scenarioName: `${persona.name} evaluation` });
        setView('evaluations');
      }
      notify('success', result.message || 'Session stage updated.');
    } catch (error) {
      setLifecycleError(
        error instanceof Error
          ? error.message
          : 'Unable to update session stage.',
      );
      await loadWorkspace();
    } finally {
      setBusy(false);
    }
  };

  const beginEvaluation = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!evaluationTarget || !evaluationDetail || scenarioLoading || busy)
      return;
    setBusy(true);
    evaluation.reportScenarioError(null);
    try {
      await evaluation.createScenario(
        buildScenarioRequest(
          evaluationTarget,
          evaluationDetail,
          scenarioDraft.draft,
        ),
      );
    } catch (error) {
      evaluation.reportScenarioError(
        error instanceof Error
          ? error.message
          : 'Unable to create or load the scenario.',
      );
    } finally {
      setBusy(false);
    }
  };

  const reviseScenario = (scenario: ScenarioDetail) => {
    scenarioDraft.markChanged(true);
    scenarioDraft.update(revisedScenarioDraft(scenario));
    evaluation.clearScenario();
    scenarioDraft.showEditor(true);
  };

  const runLifecycle = async (
    action: LifecycleAction,
    persona: PersonaSummary,
    retirementConfirmed = false,
  ) => {
    if (action === 'retire' && persona.authoringSource === 'platform') return;
    if (action === 'retire' && !retirementConfirmed) {
      setLifecycleError(null);
      setRetirementName('');
      setRetiringPersona(persona);
      return;
    }
    if (
      action === 'retire' &&
      (busy || retirementName !== (persona.name || persona.personaId))
    )
      return;
    const linkedSession = sessions.find(
      (session) =>
        session.finalized_persona_id === persona.personaId &&
        session.finalized_persona_version === persona.version,
    );
    if (
      linkedSession &&
      ((action === 'promote' && linkedSession.status === 'AWAITING_REVIEW') ||
        (action === 'quality-approve' &&
          linkedSession.status === 'QUALITY_REVIEW'))
    ) {
      await reviewAuthoringSession(
        linkedSession,
        action === 'promote' ? 'approve' : 'quality-approve',
      );
      if (selected) {
        const updated = await agentBuilderService.getPersona(
          persona.personaId,
          persona.version,
        );
        setSelected(updated);
        setDetail(updated);
      }
      return;
    }
    setBusy(true);
    setLifecycleError(null);
    setActivationWarning(null);
    try {
      const result = await agentBuilderService.lifecycle(
        action,
        persona.personaId,
        persona.version,
        TENANT_ID,
        action === 'approve' && linkedSession?.status === 'SANDBOX_EXPERIMENT'
          ? linkedSession.session_id
          : undefined,
      );
      if (result?.warning)
        setActivationWarning(
          `Persona approved but not yet live: ${result.warning}`,
        );
      notify(
        'success',
        result?.message ||
          `${persona.name}: ${action.replace(/-/g, ' ')} completed.`,
      );
      await loadWorkspace();
      if (action === 'retire') {
        setRetiringPersona(null);
        setSelected(null);
        setDetail(null);
        return;
      }
      if (
        action === 'approve' &&
        evaluationTarget?.personaId === persona.personaId &&
        evaluationTarget.version === persona.version
      ) {
        setEvaluationTarget(null);
        evaluation.resetSandbox();
      }
      if (selected?.personaId === persona.personaId) {
        const updated = await agentBuilderService.getPersona(
          persona.personaId,
          persona.version,
        );
        setSelected(updated);
        setDetail(updated);
      }
    } catch (error) {
      setLifecycleError(
        error instanceof Error ? error.message : 'Lifecycle transition failed.',
      );
      await loadWorkspace();
      notify(
        'error',
        error instanceof Error ? error.message : `Unable to ${action} persona.`,
      );
    } finally {
      setBusy(false);
    }
  };

  const forkPersona = async (persona: PersonaSummary) => {
    setBusy(true);
    try {
      const fork = await agentBuilderService.fork(
        persona.personaId,
        persona.version,
        TENANT_ID,
      );
      notify('success', `Created draft ${fork.newVersion}.`);
      setSelected(null);
      setDetail(null);
      setView('marketplace');
      setSource('portal');
      setQuery('');
      await loadWorkspace();
    } catch (error) {
      notify(
        'error',
        error instanceof Error ? error.message : 'Unable to fork persona.',
      );
    } finally {
      setBusy(false);
    }
  };

  const navItems: Array<{ id: View; label: string; icon: string }> = [
    { id: 'marketplace', label: 'Marketplace', icon: 'grid' },
    { id: 'authoring', label: 'Builder', icon: 'chat' },
    { id: 'evaluations', label: 'Evaluations', icon: 'chart' },
    { id: 'terminology', label: 'Terminology', icon: 'search' },
    { id: 'admin', label: 'Platform assets', icon: 'settings' },
  ];
  const isFocusedAuthoring = view === 'authoring' && Boolean(sessionId);
  const returnToEvaluationList = () => {
    guardScenarioAction(() => {
      setEvaluationTarget(null);
      evaluation.reset();
      scenarioDraft.showEditor(false);
    });
  };
  const navigateWorkspace = (nextView: View) => {
    guardScenarioAction(() => {
      // Re-clicking Evaluations while on it returns to the persona list; arriving from another view resumes the open persona.
      if (nextView === 'evaluations' && view === 'evaluations')
        returnToEvaluationList();
      setView(nextView);
    });
  };

  return (
    <div
      className={`${isFocusedAuthoring ? 'fixed inset-0 z-30 overflow-hidden' : 'min-h-[calc(100vh-4rem)]'} bg-[#f5f7fb] text-slate-900`}
    >
      {pendingDraftAction && (
        <ConfirmationDialog
          title="Discard unsaved test scenario?"
          message="This scenario has not been created yet. Discard it to leave, or continue editing to keep your changes."
          confirmLabel="Discard"
          cancelLabel="Continue editing"
          tone="danger"
          onCancel={() => scenarioDraft.cancelPending()}
          onConfirm={() => {
            scenarioDraft.beginDiscard();
            removeScenarioRecovery();
            scenarioDraft.markChanged(false);
            scenarioDraft.showEditor(false);
            scenarioDraft.update({
              scenarioName: `${evaluationTarget?.name || 'Persona'} evaluation`,
            });
            scenarioDraft.update({ scenarioQuestion: '' });
            scenarioDraft.update({ scenarioScoring: newScenarioScoring() });
            scenarioDraft.update({ scenarioParams: '{}' });
            scenarioDraft.update({ seedDescription: '' });
            scenarioDraft.update({ seedGroups: [newCohortGroup()] });
            scenarioDraft.update({ hitlComparisonEnabled: false });
            scenarioDraft.update({ hitlRefineInstruction: '' });
            scenarioDraft.update({ hitlApplyToCount: 10 });
            scenarioDraft.update({ hitlGoldSets: '' });
            scenarioDraft.update({
              testSettings: Object.fromEntries(
                (evaluationDetail?.params ?? [])
                  .filter((param) => param.default !== undefined)
                  .map((param) => [param.id, param.default]),
              ),
            });
            scenarioDraft.cancelPending();
            pendingDraftAction();
            scenarioDraft.endDiscard();
          }}
        />
      )}
      {recoveredDraft && view !== 'evaluations' && !hasUnsavedScenario && (
        <div className="border-b border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-950">
          Unsaved test scenario: {recoveredDraft.name}{' '}
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => setView('evaluations')}
          >
            Review draft
          </button>
        </div>
      )}
      <div
        className={`flex ${isFocusedAuthoring ? 'h-full min-h-0' : 'min-h-[calc(100vh-4rem)]'}`}
      >
        {!isFocusedAuthoring && (
          <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-800 bg-[#111827] text-slate-300 lg:flex">
            <div className="border-b border-slate-800 px-5 py-5">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-400 text-slate-950">
                  <Icon name="sparkle" className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">
                    AgentBuilder
                  </p>
                  <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500">
                    Persona studio
                  </p>
                </div>
              </div>
            </div>
            <div className="px-3 py-5">
              <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-600">
                Workspace
              </p>
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateWorkspace(item.id)}
                  className={`mb-1 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${view === item.id ? 'bg-slate-800 text-white ring-1 ring-slate-700' : 'text-slate-400 hover:bg-slate-900 hover:text-white'}`}
                >
                  <Icon name={item.icon} />
                  {item.label}
                  {item.id === 'authoring' && inProgressCount > 0 && (
                    <span className="ml-auto rounded-full bg-cyan-400/10 px-2 py-0.5 text-[10px] text-cyan-300">
                      {inProgressCount}
                    </span>
                  )}
                </button>
              ))}
            </div>
            <div className="mt-auto border-t border-slate-800 p-4">
              <div className="rounded-xl bg-slate-900 p-3">
                <p className="text-xs font-medium text-slate-300">
                  Sandbox first
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                  Evaluate in an isolated tenant before promoting a persona.
                </p>
              </div>
            </div>
          </aside>
        )}

        <main
          className={`min-w-0 flex-1 ${isFocusedAuthoring ? 'flex min-h-0 flex-col' : ''}`}
        >
          <header
            className={`${isFocusedAuthoring ? 'hidden' : 'sticky top-0 z-20 shrink-0 border-b border-slate-200/80 bg-white/90 backdrop-blur-xl'}`}
          >
            <div
              className={`flex flex-wrap items-center justify-between gap-3 px-4 sm:px-7 ${isFocusedAuthoring ? 'py-2' : 'py-3'}`}
            >
              {!isFocusedAuthoring && (
                <div className="flex items-center gap-2 lg:hidden">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-950 text-cyan-300">
                    <Icon name="sparkle" />
                  </div>
                  <span className="text-sm font-semibold">AgentBuilder</span>
                </div>
              )}
              {!isFocusedAuthoring && (
                <div className="hidden lg:block">
                  <p className="text-xs text-slate-500">
                    Platform /{' '}
                    <span className="text-slate-800">
                      {navItems.find((item) => item.id === view)?.label}
                    </span>
                  </p>
                </div>
              )}
              <div className="flex items-center gap-2">
                <span className="hidden rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 sm:inline-flex">
                  AGENTBUILDER ACCESS
                </span>
                <Button
                  onClick={() => guardScenarioAction(() => navigate('/'))}
                >
                  <Icon name="arrow" className="h-3.5 w-3.5 rotate-180" />
                  Exit portal
                </Button>
              </div>
            </div>
            {!isFocusedAuthoring && (
              <div className="flex gap-1 overflow-x-auto border-t border-slate-100 px-3 py-2 lg:hidden">
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => navigateWorkspace(item.id)}
                    className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium ${view === item.id ? 'bg-slate-950 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                  >
                    <Icon name={item.icon} />
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </header>

          <div
            className={
              isFocusedAuthoring
                ? 'flex min-h-0 flex-1 flex-col px-2 py-2 sm:px-3'
                : 'mx-auto max-w-[1500px] px-4 py-6 sm:px-7 sm:py-8'
            }
          >
            {lifecycleError && (
              <p
                role="alert"
                className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
              >
                {lifecycleError}
              </p>
            )}
            {activationWarning && (
              <p
                role="alert"
                className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
              >
                {activationWarning}
              </p>
            )}
            {toast && (
              <div
                className={`mb-4 rounded-lg border px-4 py-3 text-sm ${toast.kind === 'error' ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}
              >
                {toast.text}
              </div>
            )}

            {view === 'marketplace' && (
              <section>
                <div className="mb-6 flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
                  <div>
                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-700">
                      Build · evaluate · deploy
                    </p>
                    <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                      Agent Marketplace
                    </h1>
                    <p className="mt-2 max-w-2xl text-sm text-slate-500">
                      Discover production agents, adapt a proven persona, or
                      build one for your workflow.
                    </p>
                  </div>
                  <Button
                    tone="dark"
                    onClick={() => {
                      setShowCreate(true);
                      setView('authoring');
                    }}
                  >
                    <Icon name="plus" />
                    New persona
                  </Button>
                </div>
                <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
                  {[
                    [
                      'Available personas',
                      personas.length,
                      'Across platform and workspace',
                    ],
                    ['My personas', mine.length, 'Owned by your account'],
                    ['In progress', inProgressCount, 'Authoring sessions'],
                    [
                      'Production ready',
                      personas.filter(
                        (persona) => persona.lifecycleState === 'MONITORING',
                      ).length,
                      'Approved versions',
                    ],
                  ].map(([label, value, hint]) => (
                    <div
                      key={String(label)}
                      className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm shadow-slate-900/[0.02]"
                    >
                      <p className="text-[11px] font-medium text-slate-500">
                        {label}
                      </p>
                      <p className="mt-1 text-2xl font-semibold tracking-tight">
                        {value}
                      </p>
                      <p className="mt-1 text-[10px] text-slate-400">{hint}</p>
                    </div>
                  ))}
                </div>
                <div className="mb-4 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center">
                  <div className="relative min-w-0 flex-1">
                    <Icon
                      name="search"
                      className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Find a persona by name or capability…"
                      className="w-full rounded-lg border border-transparent bg-slate-50 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-cyan-300 focus:bg-white focus:ring-2 focus:ring-cyan-100"
                    />
                  </div>
                  <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
                    {(['all', 'platform', 'portal'] as const).map((value) => (
                      <button
                        key={value}
                        onClick={() => setSource(value)}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors ${source === value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                      >
                        {value === 'all' ? 'All personas' : value}
                      </button>
                    ))}
                  </div>
                  <Button onClick={() => void loadWorkspace()} disabled={busy}>
                    Refresh
                  </Button>
                </div>
                <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
                  {visiblePersonas.map((persona) => (
                    <article
                      key={`${persona.personaId}-${persona.version}`}
                      className="group flex min-h-52 min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-3 shadow-sm shadow-slate-900/[0.02] transition-all hover:-translate-y-0.5 hover:border-cyan-300 hover:shadow-lg hover:shadow-cyan-900/[0.06] sm:p-4"
                    >
                      <div className="mb-3 flex min-w-0 flex-col items-start gap-2 sm:flex-row sm:justify-between sm:gap-3">
                        <div className="flex w-full min-w-0 items-center gap-2 sm:flex-1">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-950 text-cyan-300">
                            <Icon name="sparkle" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-2 break-words text-sm font-semibold">
                              {persona.name}
                            </p>
                            <p className="break-all font-mono text-[10px] text-slate-400">
                              {persona.personaId}
                            </p>
                          </div>
                        </div>
                        <div className="max-w-full self-start sm:shrink-0">
                          <StatusBadge value={persona.lifecycleState} />
                        </div>
                      </div>
                      <p className="line-clamp-3 flex-1 break-words text-xs leading-relaxed text-slate-500">
                        {persona.description || 'No description provided.'}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-slate-100 px-2 py-1 text-[10px] font-medium text-slate-600">
                          {persona.personaType}
                        </span>
                        <span className="rounded bg-slate-100 px-2 py-1 font-mono text-[10px] text-slate-600">
                          {persona.version}
                        </span>
                        <span
                          className={`rounded px-2 py-1 text-[10px] font-medium ${persona.authoringSource === 'platform' ? 'bg-indigo-50 text-indigo-700' : 'bg-cyan-50 text-cyan-700'}`}
                        >
                          {persona.authoringSource}
                        </span>
                        {persona.scope && (
                          <span className="rounded bg-slate-100 px-2 py-1 text-[10px] text-slate-600">
                            {persona.scope} scope
                          </span>
                        )}
                      </div>
                      <div className="mt-4 flex flex-col items-start gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
                        <span className="break-words text-[10px] text-slate-400">
                          Updated {dateTime(persona.updatedAt)}
                        </span>
                        <div className="flex flex-wrap gap-x-3 gap-y-2 sm:gap-2">
                          {persona.lifecycleState === 'UAT_TRAINING' && (
                            <button
                              onClick={() => {
                                setEvaluationTarget(persona);
                                evaluation.resetSandbox();
                                scenarioDraft.update({
                                  scenarioName: `${persona.name} evaluation`,
                                });
                                scenarioDraft.update({ scenarioQuestion: '' });
                                setView('evaluations');
                              }}
                              className="text-xs font-medium text-slate-500 hover:text-cyan-700"
                            >
                              Evaluate
                            </button>
                          )}
                          <button
                            onClick={() => void openPersona(persona)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-900 hover:text-cyan-700"
                          >
                            Inspect <Icon name="arrow" className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
                {visiblePersonas.length === 0 && (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
                    <p className="text-sm font-medium">
                      No personas match this view
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Try another source filter or search term.
                    </p>
                  </div>
                )}
              </section>
            )}

            {view === 'authoring' && (
              <section
                className={
                  sessionId ? 'flex min-h-0 flex-1 flex-col gap-2' : 'space-y-4'
                }
              >
                {activeSession &&
                  sessionId &&
                  activeSession.status !== 'IN_PROGRESS' && (
                    <details className="shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-2">
                      <summary className="cursor-pointer text-xs font-semibold text-slate-700">
                        Lifecycle and review actions
                      </summary>
                      <div className="mt-3 space-y-3">
                        <LifecycleProgress
                          state={
                            activeSession.status === 'QUALITY_REVIEW'
                              ? 'QUALITY_GATE_PENDING'
                              : activeSession.status === 'SANDBOX_EXPERIMENT'
                                ? 'UAT_TRAINING'
                                : activeSession.status === 'COMPLETE'
                                  ? 'MONITORING'
                                  : 'DRAFT'
                          }
                        />
                        <div className="flex flex-wrap gap-2">
                          {activeSession.finalized_persona_id && (
                            <Button
                              disabled={busy || chatBusy}
                              onClick={() => {
                                const persona = personas.find(
                                  (item) =>
                                    item.personaId ===
                                      activeSession.finalized_persona_id &&
                                    item.version ===
                                      activeSession.finalized_persona_version,
                                );
                                if (persona) void openPersona(persona);
                                else
                                  setLifecycleError(
                                    'Refresh the workspace to load the generated persona.',
                                  );
                              }}
                            >
                              Inspect generated persona
                            </Button>
                          )}
                          {activeSession.status === 'AWAITING_REVIEW' && (
                            <Button
                              tone="accent"
                              disabled={busy || chatBusy}
                              onClick={() => {
                                setConfirmation({
                                  title: 'Approve draft content?',
                                  message:
                                    'This will send the draft to quality review. You can no longer edit it during that review.',
                                  confirmLabel: 'Approve content',
                                  tone: 'primary',
                                  onConfirm: () =>
                                    reviewAuthoringSession(
                                      activeSession,
                                      'approve',
                                    ),
                                });
                              }}
                            >
                              Approve content
                            </Button>
                          )}
                          {activeSession.status === 'QUALITY_REVIEW' && (
                            <Button
                              tone="accent"
                              disabled={busy}
                              onClick={() => {
                                setConfirmation({
                                  title: 'Enter sandbox?',
                                  message:
                                    'Confirm the quality review and move this persona into the sandbox for evaluation.',
                                  confirmLabel: 'Approve and enter sandbox',
                                  tone: 'primary',
                                  onConfirm: () =>
                                    reviewAuthoringSession(
                                      activeSession,
                                      'quality-approve',
                                    ),
                                });
                              }}
                            >
                              Quality approve & enter sandbox
                            </Button>
                          )}
                          {activeSession.status === 'SANDBOX_EXPERIMENT' && (
                            <Button
                              tone="accent"
                              disabled={busy}
                              onClick={async () => {
                                if (
                                  !activeSession.finalized_persona_id ||
                                  !activeSession.finalized_persona_version
                                ) {
                                  setLifecycleError(
                                    'This session has no finalized persona version.',
                                  );
                                  return;
                                }
                                try {
                                  const persona =
                                    await agentBuilderService.getPersona(
                                      activeSession.finalized_persona_id,
                                      activeSession.finalized_persona_version,
                                    );
                                  setEvaluationTarget(persona);
                                  evaluation.resetSandbox();
                                  scenarioDraft.update({
                                    scenarioName: `${persona.name} evaluation`,
                                  });
                                  void refreshEvalRuns(persona);
                                  setView('evaluations');
                                } catch (error) {
                                  setLifecycleError(
                                    error instanceof Error
                                      ? error.message
                                      : 'Unable to open sandbox.',
                                  );
                                }
                              }}
                            >
                              Open sandbox evaluations
                            </Button>
                          )}
                          {[
                            'AWAITING_REVIEW',
                            'QUALITY_REVIEW',
                            'SANDBOX_EXPERIMENT',
                          ].includes(activeSession.status) && (
                            <Button
                              tone="danger"
                              disabled={busy || chatBusy}
                              onClick={() => {
                                setRejectReason('');
                                setRejectSession(activeSession);
                              }}
                            >
                              Request revisions
                            </Button>
                          )}
                        </div>
                      </div>
                    </details>
                  )}
                <AuthoringWorkspace
                  authoring={authoring}
                  sessions={sessions}
                  busy={busy}
                  onNewPersona={() => setShowCreate(true)}
                  onRefresh={loadWorkspace}
                  onAbandon={(id) => void abandonSession(id)}
                />
              </section>
            )}

            {view === 'evaluations' && (
              <section className="space-y-5">
                {recoveredDraft && !hasUnsavedScenario && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
                    <p className="text-sm font-semibold text-amber-950">
                      Unsaved scenario: {recoveredDraft.name}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button
                        onClick={() => {
                          scenarioDraft.prepareRestore(recoveredDraft.target);
                          setEvaluationTarget(recoveredDraft.target);
                          scenarioDraft.update({
                            scenarioName: recoveredDraft.name,
                          });
                          scenarioDraft.update({
                            scenarioQuestion: recoveredDraft.question,
                          });
                          scenarioDraft.update({
                            scenarioScoring: recoveredDraft.scoring,
                          });
                          scenarioDraft.update({
                            testSettings: recoveredDraft.settings,
                          });
                          scenarioDraft.update({
                            scenarioParams: recoveredDraft.params,
                          });
                          scenarioDraft.update({
                            seedDescription: recoveredDraft.description,
                          });
                          scenarioDraft.update({
                            seedGroups: recoveredDraft.groups,
                          });
                          scenarioDraft.update({
                            hitlComparisonEnabled: recoveredDraft.hitlEnabled,
                          });
                          scenarioDraft.update({
                            hitlRefineInstruction:
                              recoveredDraft.hitlInstruction,
                          });
                          scenarioDraft.update({
                            hitlApplyToCount: recoveredDraft.hitlCount,
                          });
                          scenarioDraft.update({
                            hitlGoldSets: recoveredDraft.goldSets,
                          });
                          evaluation.resetSandbox();
                          scenarioDraft.showEditor(true);
                          scenarioDraft.markChanged(true);
                        }}
                      >
                        Resume draft
                      </Button>
                      <Button onClick={removeScenarioRecovery}>
                        Discard draft
                      </Button>
                    </div>
                  </div>
                )}
                {evaluationTarget && (
                  <LifecycleProgress state={evaluationTarget.lifecycleState} />
                )}
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-cyan-700">
                      Isolated eval tenants
                    </p>
                    <h1 className="mt-1 text-2xl font-semibold tracking-tight">
                      {evaluationTarget
                        ? evaluationTarget.name
                        : 'Evaluation lab'}
                    </h1>
                    {evaluationTarget && (
                      <p className="mt-1 break-all text-xs font-medium text-slate-600">
                        Version {evaluationTarget.version}
                      </p>
                    )}
                    <p className="mt-1 text-sm text-slate-500">
                      Seed controlled FHIR cohorts, replay scenarios, and
                      inspect quality traces before production approval.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {evaluationTarget && !scenarioId && !showScenarioDraft && (
                      <Button
                        tone="accent"
                        onClick={() => scenarioDraft.showEditor(true)}
                      >
                        <Icon name="plus" />
                        Draft new test scenario
                      </Button>
                    )}
                    {evaluationTarget && (
                      <Button onClick={returnToEvaluationList}>
                        Back to personas
                      </Button>
                    )}
                    <Button onClick={() => void loadWorkspace()}>
                      Refresh personas
                    </Button>
                  </div>
                </div>
                {evaluationTarget && (
                  <PreviousEvalData
                    key={`seed-history:${evaluationTarget.personaId}`}
                    personaId={evaluationTarget.personaId}
                    personaVersion={evaluationTarget.version}
                    tenantId={TENANT_ID}
                    currentSystemPrompt={evaluationDetail?.systemPrompt}
                    canWrite={Boolean(
                      evaluationDetail?.tools?.includes('fhir_mutate') ||
                      evaluationDetail?.toolConfig?.fhir_mutate,
                    )}
                    onScenarioUpdated={(scenario) => {
                      evaluation.scenarioUpdated(scenario);
                    }}
                    refreshKey={`${seedJob?.seedJobId || ''}:${seedJob?.seedStatus || ''}:${evalRun?.runId || ''}:${evalRun?.runStatus || ''}`}
                    disabled={
                      busy ||
                      ['PENDING', 'SEEDING'].includes(
                        seedJob?.seedStatus ?? '',
                      ) ||
                      ['PENDING', 'RUNNING'].includes(evalRun?.runStatus ?? '')
                    }
                    onSubmit={submitEvaluation}
                    submittedTenantId={evalRun?.evalTenantId}
                    onPromptApplied={async (version, systemPrompt) => {
                      await agentBuilderService.updateSystemPrompt(
                        evaluationTarget.personaId,
                        version,
                        TENANT_ID,
                        systemPrompt,
                      );
                      if (evaluationTarget.version === version)
                        setEvaluationDetail(
                          await agentBuilderService.getPersona(
                            evaluationTarget.personaId,
                            version,
                          ),
                        );
                      notify('success', 'Refined system prompt applied.');
                    }}
                  />
                )}
                {evaluationTarget && (
                  <SavedScenarioPicker
                    key={`scenario-picker:${evaluationTarget.personaId}`}
                    personaId={evaluationTarget.personaId}
                    refreshKey={scenarioId}
                    onLoading={evaluation.reportScenarioLoading}
                    disabled={
                      busy ||
                      ['PENDING', 'SEEDING'].includes(
                        seedJob?.seedStatus ?? '',
                      ) ||
                      ['PENDING', 'RUNNING'].includes(evalRun?.runStatus ?? '')
                    }
                    onSelect={(scenario) =>
                      guardScenarioAction(() => {
                        evaluation.selectScenario(scenario);
                        scenarioDraft.showEditor(false);
                      })
                    }
                  />
                )}
                {evaluationTarget && scenarioError && (
                  <p
                    role="alert"
                    className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
                  >
                    {scenarioError}
                  </p>
                )}
                {evaluationTarget && scenarioId && (
                  <div className="space-y-3">
                    {savedScenario && (
                      <>
                        <ScenarioBlueprint scenario={savedScenario} />
                        <Button
                          disabled={busy || scenarioLoading}
                          onClick={() => reviseScenario(savedScenario)}
                        >
                          Create revised scenario
                        </Button>
                      </>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {(!seedJob ||
                        ['FAILED', 'TORN_DOWN'].includes(
                          seedJob.seedStatus,
                        )) && (
                        <Button
                          disabled={busy || scenarioLoading}
                          tone="accent"
                          onClick={() => void seedSavedScenario(scenarioId)}
                        >
                          {busy
                            ? 'Preparing sandbox...'
                            : scenarioError || seedJob?.seedStatus === 'FAILED'
                              ? 'Retry seeding'
                              : 'Seed sandbox'}
                        </Button>
                      )}
                      <Button
                        disabled={
                          busy ||
                          scenarioLoading ||
                          ['PENDING', 'SEEDING'].includes(
                            seedJob?.seedStatus ?? '',
                          ) ||
                          ['PENDING', 'RUNNING'].includes(
                            evalRun?.runStatus ?? '',
                          )
                        }
                        onClick={() => {
                          evaluation.clearScenario();
                          scenarioDraft.showEditor(true);
                        }}
                      >
                        Create a different scenario
                      </Button>
                    </div>
                  </div>
                )}
                {evaluationTarget &&
                showScenarioDraft &&
                !seedJob &&
                !scenarioId ? (
                  <ScenarioEditor
                    evaluationTarget={evaluationTarget}
                    evaluationDetail={evaluationDetail}
                    evaluationDetailError={evaluationDetailError}
                    draft={scenarioDraft.draft}
                    busy={busy}
                    onChange={scenarioDraft.update}
                    onSettingsChange={scenarioDraft.updateSettings}
                    onChanged={() => scenarioDraft.markChanged(true)}
                    onSubmit={beginEvaluation}
                    onCancel={() =>
                      guardScenarioAction(() => scenarioDraft.showEditor(false))
                    }
                  />
                ) : !evaluationTarget ? (
                  <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                    {personas
                      .filter(
                        (persona) => persona.lifecycleState === 'UAT_TRAINING',
                      )
                      .map((persona) => (
                        <button
                          key={`${persona.personaId}-${persona.version}`}
                          onClick={() => {
                            setEvaluationTarget(persona);
                            scenarioDraft.showEditor(false);
                            evaluation.reset();
                            scenarioDraft.update({
                              scenarioName: `${persona.name} evaluation`,
                            });
                            scenarioDraft.update({ scenarioQuestion: '' });
                            void refreshEvalRuns(persona);
                          }}
                          className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-cyan-300"
                        >
                          <div className="flex justify-between gap-2">
                            <span className="text-sm font-semibold">
                              {persona.name}
                            </span>
                            <StatusBadge value={persona.lifecycleState} />
                          </div>
                          <p className="mt-1 break-all text-xs font-medium text-slate-600">
                            Version {persona.version}
                          </p>
                          <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                            {persona.description}
                          </p>
                          <span className="mt-3 inline-block text-xs font-semibold text-cyan-700">
                            Open evaluations &amp; previous data →
                          </span>
                        </button>
                      ))}
                    {!personas.some(
                      (persona) => persona.lifecycleState === 'UAT_TRAINING',
                    ) && (
                      <p className="col-span-full rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-sm text-slate-600">
                        No personas are ready for sandbox evaluation. Approve
                        draft content and pass the quality gate first.
                      </p>
                    )}
                  </div>
                ) : null}
                {evaluationTarget && seedJob && (
                  <div className="grid gap-4 xl:grid-cols-2">
                    {seedJob && (
                      <article className="rounded-xl border border-slate-200 bg-white p-5">
                        <div className="flex items-center justify-between">
                          <h2 className="text-sm font-semibold">
                            Sandbox seeding
                          </h2>
                          <StatusBadge value={seedJob.seedStatus} />
                        </div>
                        <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
                          <div>
                            <dt className="text-slate-500">Seed job ID</dt>
                            <dd className="mt-1 break-all font-mono text-slate-800">
                              {seedJob.seedJobId}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-slate-500">
                              Evaluation tenant
                            </dt>
                            <dd className="mt-1 break-all font-mono text-slate-800">
                              {seedJob.evalTenantId}
                            </dd>
                          </div>
                          {(seedJob.patientCount !== undefined ||
                            seedJob.seededCounts?.Patient !== undefined) && (
                            <div>
                              <dt className="text-slate-500">Patients</dt>
                              <dd className="mt-1 font-semibold">
                                {seedJob.patientCount ??
                                  seedJob.seededCounts?.Patient}
                              </dd>
                            </div>
                          )}
                          {seedJob.seededCounts &&
                            Object.keys(seedJob.seededCounts).length > 0 && (
                              <div>
                                <dt className="text-slate-500">
                                  Total resources
                                </dt>
                                <dd className="mt-1 font-semibold">
                                  {Object.values(seedJob.seededCounts).reduce(
                                    (total, count) => total + count,
                                    0,
                                  )}
                                </dd>
                              </div>
                            )}
                        </dl>
                        {['PENDING', 'SEEDING'].includes(
                          seedJob.seedStatus,
                        ) && (
                          <p
                            role="status"
                            className="mt-3 text-xs text-slate-600"
                          >
                            Generating sandbox data...
                          </p>
                        )}
                        {seedJob.seedStatus === 'COMPLETED' &&
                          (!seedJob.seededCounts ||
                            !Object.keys(seedJob.seededCounts).length) && (
                            <p className="mt-3 text-xs text-slate-500">
                              Resource counts were not provided.
                            </p>
                          )}
                        {seedJob.seededCounts && (
                          <div className="mt-3 flex flex-wrap gap-2">
                            {Object.entries(seedJob.seededCounts).map(
                              ([key, value]) => (
                                <button
                                  key={key}
                                  type="button"
                                  disabled={
                                    seedJob.seedStatus !== 'COMPLETED' ||
                                    value === 0
                                  }
                                  aria-label={`Browse seeded ${key} data`}
                                  onClick={() =>
                                    setResourceBrowseTarget({
                                      seedJobId: seedJob.seedJobId,
                                      resourceType: key,
                                    })
                                  }
                                  className="rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs text-slate-700 hover:border-cyan-400 hover:bg-cyan-50 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  {key}: <b>{value}</b> · Browse
                                </button>
                              ),
                            )}
                          </div>
                        )}
                        {seedJob.errorMessage && (
                          <p className="mt-3 text-xs text-rose-700">
                            {seedJob.errorMessage}
                          </p>
                        )}
                        {savedScenario?.scenarioId === scenarioId && (
                          <div
                            className={`mt-3 rounded-lg border p-3 text-xs ${expectedWriteTypesFromBundle(savedScenario.expectedWrites).length ? 'border-cyan-200 bg-cyan-50 text-cyan-950' : 'border-amber-200 bg-amber-50 text-amber-950'}`}
                          >
                            <span className="font-semibold">
                              Expected writes for scoring:{' '}
                            </span>
                            {expectedWriteTypesFromBundle(
                              savedScenario.expectedWrites,
                            ).length
                              ? `at least one ${expectedWriteTypesFromBundle(savedScenario.expectedWrites).join(', ')} resource. Data Accuracy will be evaluated against this gold bundle.`
                              : 'not set. Data Accuracy will be neutral for this scenario.'}
                          </div>
                        )}
                        {seedJob.seedStatus === 'COMPLETED' && (
                          <Button
                            tone="accent"
                            className="mt-4"
                            disabled={
                              busy ||
                              !evaluationTarget ||
                              evalRun?.evalTenantId === seedJob.evalTenantId ||
                              evalRuns.some(
                                (run) =>
                                  run.evalTenantId === seedJob.evalTenantId,
                              )
                            }
                            onClick={() => void submitEvaluation()}
                          >
                            <Icon name="play" />
                            Submit evaluation
                          </Button>
                        )}
                        {evalRun?.evalTenantId === seedJob.evalTenantId && (
                          <p
                            role="status"
                            className="mt-3 text-xs text-slate-600"
                          >
                            Evaluation run {evalRun.runStatus.toLowerCase()}.
                            Results appear in Run History under Previous Eval
                            Data.
                          </p>
                        )}
                      </article>
                    )}
                  </div>
                )}
              </section>
            )}

            {view === 'terminology' && <TenantTerminologyPage />}

            <PlatformAssets
              active={view === 'admin'}
              busy={busy}
              onBusyChange={setBusy}
              onNotify={notify}
            />
          </div>
        </main>
      </div>

      {selected && (
        <PersonaDrawer
          persona={selected}
          detail={detail}
          loading={detailLoading}
          busy={busy}
          onClose={() => {
            setSelected(null);
            setDetail(null);
          }}
          onAdapt={() => {
            setSourcePersonaId(selected.personaId);
            setSourcePersonaVersion(selected.version);
            setPersonaType(
              selected.personaType === 'DATA_PIPELINE'
                ? 'DATA_PIPELINE'
                : 'AGENT',
            );
            setAuthoringMode('ADAPT_FROM');
            setShowCreate(true);
            setSelected(null);
            setDetail(null);
            setView('authoring');
          }}
          onFork={() => void forkPersona(selected)}
          onEditDraft={(() => {
            const linked = sessions.find(
              (session) =>
                session.finalized_persona_id === selected.personaId &&
                session.finalized_persona_version === selected.version &&
                editableSession(session.status),
            );
            return linked
              ? () => {
                  setSelected(null);
                  setDetail(null);
                  if (linked.status === 'AWAITING_REVIEW')
                    void viewSessionHistory(linked);
                  else void resumeSession(linked);
                }
              : undefined;
          })()}
          onRequestRevisions={(() => {
            const linked = sessions.find(
              (session) =>
                session.finalized_persona_id === selected.personaId &&
                session.finalized_persona_version === selected.version &&
                [
                  'AWAITING_REVIEW',
                  'QUALITY_REVIEW',
                  'SANDBOX_EXPERIMENT',
                ].includes(session.status),
            );
            return linked
              ? () => {
                  setSelected(null);
                  setRejectReason('');
                  setRejectSession(linked);
                }
              : undefined;
          })()}
          promptSessionId={
            sessions.find(
              (session) =>
                session.finalized_persona_id === selected.personaId &&
                session.finalized_persona_version === selected.version &&
                editableSession(session.status),
            )?.session_id
          }
          onSaveSystemPrompt={async (systemPrompt) => {
            await agentBuilderService.updateSystemPrompt(
              selected.personaId,
              selected.version,
              TENANT_ID,
              systemPrompt,
            );
            const updated = await agentBuilderService.getPersona(
              selected.personaId,
              selected.version,
            );
            setDetail(updated);
            setSelected(updated);
            notify('success', 'System prompt applied.');
          }}
          onEvaluate={() => {
            setEvaluationTarget(selected);
            evaluation.resetSandbox();
            scenarioDraft.update({
              scenarioName: `${selected.name} evaluation`,
            });
            scenarioDraft.update({ scenarioQuestion: '' });
            void refreshEvalRuns(selected);
            setView('evaluations');
            setSelected(null);
          }}
          onLifecycle={(action) => void runLifecycle(action, selected)}
        />
      )}

      {resourceBrowseTarget && (
        <SeededResourceBrowser
          {...resourceBrowseTarget}
          onClose={() => setResourceBrowseTarget(null)}
        />
      )}

      {abandoningSession && (
        <Modal
          title="Abandon this authoring session?"
          onClose={() => {
            if (!busy) setAbandoningSession(null);
          }}
        >
          <div className="space-y-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="break-words text-sm font-semibold text-slate-900">
                {sessionDisplayName(abandoningSession)}
              </p>
              <p className="mt-1 break-all font-mono text-xs text-slate-600">
                {abandoningSession.session_id}
              </p>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-900">
              <p className="font-semibold">
                Please confirm that you intend to abandon this session.
              </p>
              <p className="mt-2">
                It will be marked abandoned and removed from your session list.
                This action does not retire or delete the persona definition.
              </p>
              <p className="mt-2">
                To pause and continue later, use Close session instead. To
                revise the draft, use Review &amp; edit draft.
              </p>
            </div>
            <label className="block text-sm font-medium text-slate-700">
              Type{' '}
              <span className="break-all font-semibold">
                {abandonmentTargetName(abandoningSession)}
              </span>{' '}
              to confirm abandonment
              <input
                type="text"
                value={abandonmentName}
                onChange={(event) => setAbandonmentName(event.target.value)}
                disabled={busy}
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
              <Button
                type="button"
                autoFocus
                disabled={busy}
                onClick={() => setAbandoningSession(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                tone="danger"
                disabled={
                  busy ||
                  !matchesAbandonmentName(abandonmentName, abandoningSession)
                }
                onClick={() =>
                  void abandonSession(abandoningSession.session_id, true)
                }
              >
                {busy ? 'Abandoning...' : 'Yes, abandon this session'}
              </Button>
            </div>
          </div>
        </Modal>
      )}
      {retiringPersona && (
        <Modal
          title="Retire this persona version?"
          onClose={() => {
            if (!busy) setRetiringPersona(null);
          }}
        >
          <div className="space-y-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="break-words text-sm font-semibold text-slate-900">
                {retiringPersona.name || retiringPersona.personaId}
              </p>
              <p className="mt-1 break-all font-mono text-xs text-slate-600">
                {retiringPersona.personaId} · {retiringPersona.version}
              </p>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-900">
              <p className="font-semibold">
                Please confirm that you intend to retire this version.
              </p>
              <p className="mt-2">
                This version will be marked inactive and removed from
                marketplace listings. Its stored definition is retained;
                retirement does not delete it. Other versions are not affected.
              </p>
              <p className="mt-2">
                If this persona is used in your workflows, review those
                dependencies before proceeding. To revise a draft, use Edit
                draft or Request revisions instead.
              </p>
            </div>
            <label className="block text-sm font-medium text-slate-700">
              Type{' '}
              <span className="font-semibold">
                {retiringPersona.name || retiringPersona.personaId}
              </span>{' '}
              to confirm retirement
              <input
                type="text"
                value={retirementName}
                onChange={(event) => setRetirementName(event.target.value)}
                disabled={busy}
                autoComplete="off"
                spellCheck={false}
                className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100"
              />
            </label>
            {lifecycleError && (
              <p
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
              >
                {lifecycleError}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                autoFocus
                disabled={busy}
                onClick={() => setRetiringPersona(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                tone="danger"
                disabled={
                  busy ||
                  retirementName !==
                    (retiringPersona.name || retiringPersona.personaId)
                }
                onClick={() =>
                  void runLifecycle('retire', retiringPersona, true)
                }
              >
                {busy ? 'Retiring...' : 'Yes, retire this version'}
              </Button>
            </div>
          </div>
        </Modal>
      )}
      {rejectSession && (
        <Modal
          title="Return persona to authoring"
          onClose={() => setRejectSession(null)}
        >
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void reviewAuthoringSession(
                rejectSession,
                'reject',
                rejectReason.trim(),
              );
            }}
          >
            <label className="block text-sm text-slate-700">
              Revision feedback (optional)
              <textarea
                value={rejectReason}
                onChange={(event) => setRejectReason(event.target.value)}
                rows={4}
                className="mt-2 w-full rounded-lg border border-slate-200 p-3"
              />
            </label>
            {lifecycleError && (
              <p role="alert" className="text-sm text-rose-700">
                {lifecycleError}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" onClick={() => setRejectSession(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy} tone="danger">
                Return to draft
              </Button>
            </div>
          </form>
        </Modal>
      )}
      {confirmation && (
        <ConfirmationDialog
          {...confirmation}
          busy={busy}
          onCancel={() => {
            if (!busy) setConfirmation(null);
          }}
          onConfirm={async () => {
            setConfirmation(null);
            await confirmation.onConfirm();
          }}
        />
      )}
      {showCreate && (
        <Modal title="Create a persona" onClose={() => setShowCreate(false)}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void startSession();
            }}
            className="space-y-4"
          >
            {sessionId && (
              <p className="rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs text-cyan-900">
                A different model starts a new authoring session. This session
                remains available to resume.
              </p>
            )}
            <div className="grid grid-cols-2 gap-2">
              {(['AGENT', 'DATA_PIPELINE'] as const).map((type) => (
                <button
                  type="button"
                  key={type}
                  onClick={() => setPersonaType(type)}
                  className={`rounded-lg border p-3 text-left ${personaType === type ? 'border-cyan-400 bg-cyan-50' : 'border-slate-200 hover:bg-slate-50'}`}
                >
                  <p className="text-sm font-semibold">
                    {type === 'AGENT'
                      ? 'Conversational agent'
                      : 'Data pipeline'}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {type === 'AGENT'
                      ? 'Adaptive, multi-turn assistant'
                      : 'Fixed, observable workflow'}
                  </p>
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              {(['FROM_SCRATCH', 'ADAPT_FROM'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setAuthoringMode(mode)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium ${authoringMode === mode ? 'bg-slate-950 text-white' : 'bg-slate-100 text-slate-600'}`}
                >
                  {mode === 'FROM_SCRATCH' ? 'From scratch' : 'Adapt existing'}
                </button>
              ))}
            </div>
            {authoringMode === 'ADAPT_FROM' && (
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs font-medium">
                  Source persona
                  <select
                    value={sourcePersonaId}
                    onChange={(e) => {
                      setSourcePersonaId(e.target.value);
                      setSourcePersonaVersion(
                        personas.find((p) => p.personaId === e.target.value)
                          ?.version || '',
                      );
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
                  >
                    {personas.map((p) => (
                      <option
                        key={`${p.personaId}-${p.version}`}
                        value={p.personaId}
                      >
                        {p.name} · {p.version}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-medium">
                  Version
                  <input
                    value={sourcePersonaVersion}
                    onChange={(e) => setSourcePersonaVersion(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
                  />
                </label>
              </div>
            )}
            <label className="block text-xs font-medium text-slate-700">
              Persona description <span className="text-rose-600">*</span>
              <textarea
                required
                value={personaDescription}
                onChange={(event) => setPersonaDescription(event.target.value)}
                rows={3}
                placeholder="Describe who the persona supports, what it does, and its intended outcome."
                className="mt-1 w-full rounded-lg border border-slate-200 p-3 text-sm outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-100"
              />
            </label>
            {conversationModels && conversationModels.models.length > 1 ? (
              <label className="block text-xs font-medium text-slate-700">
                Conversation model
                <select
                  value={chosenModelId}
                  onChange={(event) =>
                    authoring.chooseModel(event.target.value)
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  {conversationModels.models.map((model) => (
                    <option key={model.id} value={model.id}>
                      {model.displayName}
                      {model.default ? ' (default)' : ''}
                    </option>
                  ))}
                </select>
                <span className="mt-1 block text-xs font-normal text-slate-500">
                  {
                    conversationModels.models.find(
                      (model) => model.id === chosenModelId,
                    )?.description
                  }
                </span>
              </label>
            ) : conversationModels?.models.length === 1 ? (
              <p className="text-xs text-slate-600">
                Conversation model: {conversationModels.models[0].displayName}
              </p>
            ) : modelsError ? (
              <p className="text-xs text-amber-700" role="status">
                Models unavailable: {modelsError}. The server default will be
                used.
              </p>
            ) : (
              <p className="text-xs text-slate-500">
                Loading conversation models…
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" onClick={() => setShowCreate(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                tone="dark"
                disabled={busy || !personaDescription.trim()}
              >
                {busy ? 'Starting…' : 'Start authoring'}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};

const Modal: React.FC<{
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ title, onClose, children }) => (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
    role="dialog"
    aria-modal="true"
    aria-label={title}
    onClick={onClose}
  >
    <div
      className="w-full max-w-xl rounded-2xl bg-white p-5 shadow-2xl"
      onClick={(event) => event.stopPropagation()}
    >
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-base font-semibold">{title}</h2>
        <button
          onClick={onClose}
          className="rounded-md p-1 text-slate-400 hover:bg-slate-100"
        >
          <Icon name="close" />
        </button>
      </div>
      {children}
    </div>
  </div>
);

export default AgentBuilderPage;
