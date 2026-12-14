import type {
  EvalRun,
  PersonaSummary,
  ScenarioDetail,
  SeedStatus,
} from '../../services/agentBuilderService';
import { expectedWriteTypesFromBundle } from './ScenarioScoringEditor';
import { Button, Icon, StatusBadge } from './ui';

interface SandboxSeedingCardProps {
  seedJob: SeedStatus;
  savedScenario: ScenarioDetail | null;
  scenarioId: string | null;
  evalRun: EvalRun | null;
  evalRuns: EvalRun[];
  busy: boolean;
  evaluationTarget: PersonaSummary | null;
  onBrowse: (seedJobId: string, resourceType: string) => void;
  onSubmit: () => void;
}

export function SandboxSeedingCard({
  seedJob,
  savedScenario,
  scenarioId,
  evalRun,
  evalRuns,
  busy,
  evaluationTarget,
  onBrowse,
  onSubmit,
}: SandboxSeedingCardProps) {
  const expectedWriteTypes =
    savedScenario?.scenarioId === scenarioId
      ? expectedWriteTypesFromBundle(savedScenario.expectedWrites)
      : [];

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Sandbox seeding</h2>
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
          <dt className="text-slate-500">Evaluation tenant</dt>
          <dd className="mt-1 break-all font-mono text-slate-800">
            {seedJob.evalTenantId}
          </dd>
        </div>
        {(seedJob.patientCount !== undefined ||
          seedJob.seededCounts?.Patient !== undefined) && (
          <div>
            <dt className="text-slate-500">Patients</dt>
            <dd className="mt-1 font-semibold">
              {seedJob.patientCount ?? seedJob.seededCounts?.Patient}
            </dd>
          </div>
        )}
        {seedJob.seededCounts &&
          Object.keys(seedJob.seededCounts).length > 0 && (
            <div>
              <dt className="text-slate-500">Total resources</dt>
              <dd className="mt-1 font-semibold">
                {Object.values(seedJob.seededCounts).reduce(
                  (total, count) => total + count,
                  0,
                )}
              </dd>
            </div>
          )}
      </dl>
      {['PENDING', 'SEEDING'].includes(seedJob.seedStatus) && (
        <p role="status" className="mt-3 text-xs text-slate-600">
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
          {Object.entries(seedJob.seededCounts).map(([resourceType, count]) => (
            <button
              key={resourceType}
              type="button"
              disabled={seedJob.seedStatus !== 'COMPLETED' || count === 0}
              aria-label={`Browse seeded ${resourceType} data`}
              onClick={() => onBrowse(seedJob.seedJobId, resourceType)}
              className="rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs text-slate-700 hover:border-cyan-400 hover:bg-cyan-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {resourceType}: <b>{count}</b> · Browse
            </button>
          ))}
        </div>
      )}
      {seedJob.errorMessage && (
        <p className="mt-3 text-xs text-rose-700">{seedJob.errorMessage}</p>
      )}
      {savedScenario?.scenarioId === scenarioId && (
        <div
          className={`mt-3 rounded-lg border p-3 text-xs ${expectedWriteTypes.length ? 'border-cyan-200 bg-cyan-50 text-cyan-950' : 'border-amber-200 bg-amber-50 text-amber-950'}`}
        >
          <span className="font-semibold">Expected writes for scoring: </span>
          {expectedWriteTypes.length
            ? `at least one ${expectedWriteTypes.join(', ')} resource. Data Accuracy will be evaluated against this gold bundle.`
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
            evalRuns.some((run) => run.evalTenantId === seedJob.evalTenantId)
          }
          onClick={onSubmit}
        >
          <Icon name="play" />
          Submit evaluation
        </Button>
      )}
      {evalRun?.evalTenantId === seedJob.evalTenantId && (
        <p role="status" className="mt-3 text-xs text-slate-600">
          Evaluation run {evalRun.runStatus.toLowerCase()}. Results appear in
          Run History under Previous Eval Data.
        </p>
      )}
    </article>
  );
}
