import { useState, useEffect, useCallback } from 'react';
import { agentBuilderService, type PersonaSummary, type SeedStatus, type ScenarioDetail, type EvalRun } from '../../services/agentBuilderService';

interface EvaluationOptions {
  evaluationTarget: PersonaSummary | null; tenantId: string; busy: boolean;
  onBusyChange: (busy: boolean) => void; onNotify: (kind: 'success' | 'error', text: string) => void;
  onScenarioCreated: () => void; onOpen: () => void;
}
export function useAgentEvaluation({ evaluationTarget, tenantId, busy, onBusyChange, onNotify, onScenarioCreated, onOpen }: EvaluationOptions) {
  const [seedJob, setSeedJob] = useState<SeedStatus | null>(null);
  const [evalRun, setEvalRun] = useState<EvalRun | null>(null);
  const [evalRuns, setEvalRuns] = useState<EvalRun[]>([]);
  const [scenarioId, setScenarioId] = useState<string | null>(null);
  const [savedScenario, setSavedScenario] = useState<ScenarioDetail | null>(
    null,
  );
  const [scenarioError, setScenarioError] = useState<string | null>(null);
  const [scenarioLoading, setScenarioLoading] = useState(false);
  const refreshEvalRuns = useCallback(async (persona: PersonaSummary) => {
    try {
      setEvalRuns(
        await agentBuilderService.listEvalRuns(persona.personaId, tenantId),
      );
    } catch (error) {
      onNotify(
        'error',
        error instanceof Error
          ? error.message
          : 'Unable to load evaluation runs.',
      );
    }
  }, []);

  const seedSavedScenario = async (id: string) => {
    if (!evaluationTarget || scenarioLoading) return;
    onBusyChange(true);
    setScenarioError(null);
    try {
      const blueprint = await agentBuilderService.getScenario(id);
      if (
        blueprint.personaId &&
        blueprint.personaId !== evaluationTarget.personaId
      ) {
        throw new Error('This scenario belongs to a different persona.');
      }
      setSavedScenario(blueprint);
      setScenarioId(id);
      const seed = await agentBuilderService.seedScenario(id);
      setSeedJob({ ...seed, seedStatus: 'PENDING' });
      setEvalRun(null);
    } catch (error) {
      setScenarioError(
        error instanceof Error
          ? error.message
          : 'Unable to seed sandbox. Retry using the saved scenario.',
      );
    } finally {
      onBusyChange(false);
    }
  };

  useEffect(() => {
    if (
      !seedJob ||
      ['COMPLETED', 'FAILED', 'TORN_DOWN'].includes(seedJob.seedStatus)
    )
      return;
    const timer = setInterval(async () => {
      try {
        const status = await agentBuilderService.getSeedStatus(
          seedJob.seedJobId,
        );
        setSeedJob(status);
      } catch (error) {
        onNotify(
          'error',
          error instanceof Error ? error.message : 'Unable to poll seed job.',
        );
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [seedJob?.seedJobId, seedJob?.seedStatus]);

  const submitEvaluation = async (
    reusedScenario?: ScenarioDetail,
    reusedJob?: SeedStatus,
  ) => {
    const targetScenarioId = reusedScenario?.scenarioId || scenarioId;
    const targetSeedJob = reusedJob || seedJob;
    if (
      !evaluationTarget ||
      !targetScenarioId ||
      !targetSeedJob ||
      targetSeedJob.seedStatus !== 'COMPLETED' ||
      busy ||
      ['PENDING', 'RUNNING'].includes(evalRun?.runStatus ?? '')
    )
      return;
    if (
      reusedScenario?.personaId &&
      reusedScenario.personaId !== evaluationTarget.personaId
    ) {
      throw new Error('This scenario belongs to a different persona.');
    }
    if (reusedScenario && reusedJob) {
      setSavedScenario(reusedScenario);
      setScenarioId(reusedScenario.scenarioId);
      setSeedJob(reusedJob);
      setScenarioError(null);
    }
    onBusyChange(true);
    try {
      const currentScenario =
        await agentBuilderService.getScenario(targetScenarioId);
      setSavedScenario(currentScenario);
      const runs = await agentBuilderService.listEvalRuns(
        evaluationTarget.personaId,
        tenantId,
      );
      setEvalRuns(runs);
      if (runs.some((run) => run.evalTenantId === targetSeedJob.evalTenantId)) {
        throw new Error(
          'This seeded data has already been submitted for evaluation. Select another seed job or seed a new dataset.',
        );
      }
      const submitted = await agentBuilderService.submitEval({
        personaId: evaluationTarget.personaId,
        version: evaluationTarget.version,
        scenarioId: targetScenarioId,
        tenantId: tenantId,
        evalTenantId: targetSeedJob.evalTenantId,
      });
      setEvalRun({
        runId: submitted.runId,
        personaId: evaluationTarget.personaId,
        personaVersion: evaluationTarget.version,
        evalTenantId: targetSeedJob.evalTenantId,
        runStatus: 'PENDING',
        createdAt: new Date().toISOString(),
      });
    } catch (error) {
      onNotify(
        'error',
        error instanceof Error ? error.message : 'Unable to submit evaluation.',
      );
    } finally {
      onBusyChange(false);
    }
  };

  useEffect(() => {
    if (!evalRun || !['PENDING', 'RUNNING'].includes(evalRun.runStatus)) return;
    const timer = setInterval(async () => {
      try {
        setEvalRun(await agentBuilderService.getEval(evalRun.runId));
      } catch (error) {
        onNotify(
          'error',
          error instanceof Error ? error.message : 'Unable to poll evaluation.',
        );
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [evalRun?.runId, evalRun?.runStatus]);


  const resetSandbox = () => { setSeedJob(null); setEvalRun(null); setScenarioId(null); };
  const resetScenarioSelection = () => { setSavedScenario(null); setScenarioError(null); setScenarioLoading(false); setScenarioId(null); };
  const clearScenario = () => { resetSandbox(); setSavedScenario(null); setScenarioError(null); };
  const reset = () => { clearScenario(); setEvalRuns([]); };
  const selectScenario = (scenario: ScenarioDetail) => { setSavedScenario(scenario); setScenarioId(scenario.scenarioId); setScenarioError(null); setSeedJob(null); setEvalRun(null); };
  const scenarioUpdated = (scenario: ScenarioDetail) => { if (scenario.scenarioId === scenarioId) setSavedScenario(scenario); };
  const createScenario = async (request: Parameters<typeof agentBuilderService.createScenario>[0]) => {
    const scenario = await agentBuilderService.createScenario(request);
    setScenarioId(scenario.scenarioId);
    onScenarioCreated();
    const blueprint = await agentBuilderService.getScenario(scenario.scenarioId);
    setSavedScenario(blueprint); setEvalRun(null); onOpen();
    await seedSavedScenario(scenario.scenarioId);
  };
  return {
    state: { seedJob, evalRun, evalRuns, scenarioId, savedScenario, scenarioError, scenarioLoading },
    refreshEvalRuns, seedSavedScenario, submitEvaluation, createScenario,
    resetSandbox, resetScenarioSelection, clearScenario, reset, selectScenario, scenarioUpdated,
    reportScenarioError: (message: string | null) => setScenarioError(message),
    reportScenarioLoading: (loading: boolean) => setScenarioLoading(loading),
  };
}
