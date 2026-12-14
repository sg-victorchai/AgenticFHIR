import type { OnboardingSessionSummary } from '../../services/configuredAssetsService';
import { stageStatusLabel } from './onboardingModel';

export default function OnboardingPhaseNavigation({
  items,
  session,
  draftEvidence,
  updatingPhase,
  onSelectStage,
}: {
  items: readonly { label: string }[];
  session: OnboardingSessionSummary | null;
  draftEvidence: { model: boolean; apis: boolean } | null;
  updatingPhase: number | null;
  onSelectStage: (stage: number) => void;
}) {
  return (
    <nav
      aria-label="Onboarding phases"
      className="mb-2 flex items-center gap-2 overflow-x-auto border-y border-slate-200 py-2"
    >
      {items.map(({ label }, index) => {
        const number = index + 1;
        const stage = session?.stages?.find((item) => item.stage === number);
        const phaseStatus = session?.phaseStatus?.[String(number)];
        const phaseComplete =
          number <= 2 &&
          (!stage?.status || stage.status === 'NOT_STARTED') &&
          typeof phaseStatus === 'string' &&
          /^(complete|completed|done)$/i.test(phaseStatus.trim());
        const completedPhase = stage?.status === 'DONE' || phaseComplete;
        const drafted =
          !completedPhase &&
          stage?.status === 'NOT_STARTED' &&
          (number === 1
            ? draftEvidence?.model
            : number === 2
              ? draftEvidence?.apis
              : false);
        const updating = number === updatingPhase;
        const inProgress = stage?.status === 'IN_PROGRESS';
        return (
          <button
            type="button"
            key={label}
            disabled={
              !session?.serviceChangeSetId || (number !== 3 && number < 6)
            }
            onClick={() => onSelectStage(number)}
            className="flex flex-1 items-center gap-1.5 text-left disabled:cursor-default"
            title={[
              phaseComplete ? 'AI phase: Complete' : undefined,
              drafted
                ? 'Draft definitions found; recorded stage needs review'
                : undefined,
              stage?.status,
              stage?.summary,
              ...(stage?.blockers || []),
            ]
              .filter(Boolean)
              .join(' · ')}
          >
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold ${completedPhase ? 'bg-slate-200 text-slate-600' : inProgress || updating ? 'bg-cyan-800 text-white' : 'bg-slate-100 text-slate-500'}`}
            >
              {completedPhase
                ? '✓'
                : stage?.status === 'SKIPPED'
                  ? '–'
                  : stage?.status === 'STALE' || updating
                    ? '↻'
                    : number}
            </span>
            <span className="min-w-0 text-xs">
              <span
                className={`block ${inProgress || updating ? 'font-semibold text-slate-900' : 'text-slate-600'}`}
              >
                {label}
                {updating ? ' Updating' : ''}
              </span>
              <span className="block text-slate-500">
                {phaseComplete
                  ? 'AI phase complete'
                  : drafted
                    ? 'Drafted · review'
                    : stageStatusLabel(stage?.status)}
              </span>
            </span>
            {index < items.length - 1 && (
              <span
                aria-hidden="true"
                className="ml-auto h-px flex-1 bg-slate-200"
              />
            )}
          </button>
        );
      })}
    </nav>
  );
}
