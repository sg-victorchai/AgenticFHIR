import { useContext, useEffect, useRef, useState } from 'react';
import { UNSAFE_NavigationContext } from 'react-router-dom';
import type { PersonaSummary } from '../../services/agentBuilderService';
import { newScenarioScoring } from './ScenarioScoringEditor';
import {
  newCohortGroup,
  type CohortGroupDraft,
} from './EvaluationCohortEditor';

const newDraft = () => ({
  testSettings: {} as Record<string, any>,
  scenarioName: '',
  scenarioQuestion: '',
  scenarioScoring: newScenarioScoring(),
  hitlComparisonEnabled: false,
  hitlRefineInstruction: '',
  hitlApplyToCount: 10,
  hitlGoldSets: '',
  scenarioParams: '{}',
  seedDescription: '',
  seedGroups: [newCohortGroup()] as CohortGroupDraft[],
});
export type ScenarioDraft = ReturnType<typeof newDraft>;

export function useScenarioDraft(
  evaluationTarget: PersonaSummary | null,
  scenarioId: string | null,
  tenantId: string,
) {
  const { navigator } = useContext(UNSAFE_NavigationContext);
  const [draft, setDraft] = useState(newDraft);
  const {
    testSettings,
    scenarioName,
    scenarioQuestion,
    scenarioScoring,
    hitlComparisonEnabled,
    hitlRefineInstruction,
    hitlApplyToCount,
    hitlGoldSets,
    scenarioParams,
    seedDescription,
    seedGroups,
  } = draft;
  const [showScenarioDraft, setShowScenarioDraft] = useState(false);
  const scenarioDraftKey = `agentbuilder:scenario-draft:${tenantId}`;
  const [recoveredDraft, setRecoveredDraft] = useState<null | {
    target: PersonaSummary;
    name: string;
    question: string;
    scoring: ReturnType<typeof newScenarioScoring>;
    settings: Record<string, any>;
    params: string;
    description: string;
    groups: CohortGroupDraft[];
    hitlEnabled: boolean;
    hitlInstruction: string;
    hitlCount: number;
    goldSets: string;
  }>(() => {
    try {
      const stored = JSON.parse(
        localStorage.getItem(scenarioDraftKey) ||
          sessionStorage.getItem(scenarioDraftKey) ||
          'null',
      );
      return stored?.target?.personaId && Array.isArray(stored.groups)
        ? stored
        : null;
    } catch {
      return null;
    }
  });
  const [draftChanged, setDraftChanged] = useState(false);
  const [pendingDraftAction, setPendingDraftAction] = useState<
    (() => void) | null
  >(null);
  const restoringScenarioDraft = useRef(false);
  const discardingScenarioDraft = useRef(false);
  const hasUnsavedScenario = showScenarioDraft && !scenarioId && draftChanged;
  const removeScenarioRecovery = () => {
    try {
      localStorage.removeItem(scenarioDraftKey);
    } catch {}
    try {
      sessionStorage.removeItem(scenarioDraftKey);
    } catch {}
    setRecoveredDraft(null);
  };
  const guardScenarioAction = (action: () => void) => {
    if (hasUnsavedScenario && !discardingScenarioDraft.current)
      setPendingDraftAction(() => action);
    else action();
  };

  useEffect(() => {
    if (!hasUnsavedScenario || !evaluationTarget) return;
    const persistDraft = () => {
      const draft = {
        target: evaluationTarget,
        name: scenarioName,
        question: scenarioQuestion,
        scoring: scenarioScoring,
        settings: testSettings,
        params: scenarioParams,
        description: seedDescription,
        groups: seedGroups,
        hitlEnabled: hitlComparisonEnabled,
        hitlInstruction: hitlRefineInstruction,
        hitlCount: hitlApplyToCount,
        goldSets: hitlGoldSets,
      };
      const serialized = JSON.stringify(draft);
      try {
        localStorage.setItem(scenarioDraftKey, serialized);
      } catch {}
      try {
        sessionStorage.setItem(scenarioDraftKey, serialized);
      } catch {}
      setRecoveredDraft(draft);
    };
    const saveWhenHidden = () => {
      if (document.visibilityState === 'hidden') persistDraft();
    };
    persistDraft();
    document.addEventListener('visibilitychange', saveWhenHidden);
    window.addEventListener('pagehide', persistDraft);
    return () => {
      document.removeEventListener('visibilitychange', saveWhenHidden);
      window.removeEventListener('pagehide', persistDraft);
    };
  }, [
    hasUnsavedScenario,
    evaluationTarget,
    scenarioName,
    scenarioQuestion,
    scenarioScoring,
    testSettings,
    scenarioParams,
    seedDescription,
    seedGroups,
    hitlComparisonEnabled,
    hitlRefineInstruction,
    hitlApplyToCount,
    hitlGoldSets,
    scenarioDraftKey,
  ]);

  useEffect(() => {
    if (!hasUnsavedScenario) return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [hasUnsavedScenario]);

  useEffect(() => {
    if (!hasUnsavedScenario) return;
    const originalPush = navigator.push;
    const originalReplace = navigator.replace;
    navigator.push = (...args) =>
      guardScenarioAction(() => originalPush.apply(navigator, args));
    navigator.replace = (...args) =>
      guardScenarioAction(() => originalReplace.apply(navigator, args));
    const currentIndex = window.history.state?.idx;
    let restoringHistory = false;
    const guardHistory = (event: PopStateEvent) => {
      if (restoringHistory) {
        restoringHistory = false;
        event.stopImmediatePropagation();
        return;
      }
      const nextIndex = event.state?.idx;
      if (typeof currentIndex !== 'number' || typeof nextIndex !== 'number')
        return;
      if (
        window.confirm(
          'Discard the unsaved test scenario and leave? Choose Cancel to continue editing.',
        )
      ) {
        removeScenarioRecovery();
        setDraftChanged(false);
        return;
      }
      event.stopImmediatePropagation();
      if (currentIndex !== nextIndex) {
        restoringHistory = true;
        window.history.go(currentIndex - nextIndex);
      }
    };
    window.addEventListener('popstate', guardHistory, true);
    return () => {
      navigator.push = originalPush;
      navigator.replace = originalReplace;
      window.removeEventListener('popstate', guardHistory, true);
    };
  }, [hasUnsavedScenario, navigator]);

  const update = (patch: Partial<ScenarioDraft>) =>
    setDraft((previous) => ({ ...previous, ...patch }));
  const updateSettings = (
    change: (
      settings: ScenarioDraft['testSettings'],
    ) => ScenarioDraft['testSettings'],
  ) =>
    setDraft((previous) => ({
      ...previous,
      testSettings: change(previous.testSettings),
    }));
  return {
    draft,
    update,
    updateSettings,
    recoveredDraft,
    pendingDraftAction,
    hasUnsavedScenario,
    showScenarioDraft,
    guardScenarioAction,
    removeScenarioRecovery,
    markChanged: (changed: boolean) => setDraftChanged(changed),
    showEditor: (show: boolean) => setShowScenarioDraft(show),
    cancelPending: () => setPendingDraftAction(null),
    consumeRestore: () => {
      const restoring = restoringScenarioDraft.current;
      restoringScenarioDraft.current = false;
      return restoring;
    },
    prepareRestore: (target: PersonaSummary) => {
      restoringScenarioDraft.current =
        evaluationTarget?.personaId !== target.personaId ||
        evaluationTarget?.version !== target.version;
    },
    beginDiscard: () => {
      discardingScenarioDraft.current = true;
    },
    endDiscard: () => {
      discardingScenarioDraft.current = false;
    },
  };
}
