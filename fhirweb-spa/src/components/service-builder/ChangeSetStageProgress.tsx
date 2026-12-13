import type { ServiceChangeSet } from '../../services/serviceChangeSetService';
import {
  stageDefinitions,
  stageStatusLabel,
  type StageStatus,
} from './changeSetModel';

export default function ChangeSetStageProgress({
  current,
  stageNumber,
  busy,
  onMarkStage,
}: {
  current: ServiceChangeSet | null;
  stageNumber: number;
  busy: boolean;
  onMarkStage: (stage: number, status: StageStatus) => void;
}) {
  const stage = current?.stages?.find((entry) => entry.stage === stageNumber);
  const name = stageDefinitions.find(
    (entry) => entry.stage === stageNumber,
  )?.name;
  const editable = current?.status === 'DRAFT' && current.permissions?.canEdit;
  return (
    <section
      aria-label={`${name} onboarding set progress`}
      className="border-l-4 border-slate-200 bg-slate-50 p-3 text-sm"
    >
      <h3 className="font-semibold">{name} · entire onboarding set</h3>
      <p>{stageStatusLabel(stage?.status)}</p>
      {stage?.summary && <p className="mt-1 break-words">{stage.summary}</p>}
      {stage?.blockers
        ?.filter(
          (blocker) =>
            !stage.summary?.includes(
              blocker.replace(/^failing tests:\s*/i, ''),
            ),
        )
        .map((blocker) => (
          <p key={blocker} className="mt-1 break-words text-amber-800">
            {stageNumber === 6 &&
            /^load test data \(seed_sandbox or \$seed\), or skip the stage$/i.test(
              blocker.trim(),
            )
              ? 'Load test data for this onboarding set, or skip this stage.'
              : blocker}
          </p>
        ))}
      {stage && editable && stageNumber >= 4 && stageNumber <= 7 && (
        <div className="mt-2 flex flex-wrap gap-3">
          {stage.status === 'DONE' || stage.status === 'SKIPPED' ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onMarkStage(stageNumber, 'IN_PROGRESS')}
              className="text-cyan-800 underline disabled:opacity-50"
            >
              Reopen {name?.toLowerCase()} for onboarding set
            </button>
          ) : (
            <>
              {stageNumber <= 5 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onMarkStage(stageNumber, 'DONE')}
                  className="text-cyan-800 underline disabled:opacity-50"
                >
                  Mark {name?.toLowerCase()} complete for onboarding set
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => onMarkStage(stageNumber, 'SKIPPED')}
                className="text-cyan-800 underline disabled:opacity-50"
              >
                Skip {name?.toLowerCase()} for onboarding set
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
