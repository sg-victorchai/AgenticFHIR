import type { ServiceChangeSet } from '../../services/serviceChangeSetService';

export type ReviewAction =
  | 'promote'
  | 'submit'
  | 'approve'
  | 'reject'
  | 'retract'
  | 'discard';
export default function ChangeSetReviewActions({
  current,
  busy,
  etag,
  onValidate,
  onAction,
}: {
  current: ServiceChangeSet;
  busy: boolean;
  etag: string | null;
  onValidate: () => void;
  onAction: (action: ReviewAction) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        disabled={busy}
        onClick={onValidate}
        className="rounded border border-slate-300 px-3 py-2 text-sm"
      >
        Check readiness
      </button>
      {(
        [
          'promote',
          'submit',
          'approve',
          'reject',
          'retract',
          'discard',
        ] as const
      )
        .filter(
          (action) =>
            current.permissions?.[
              `can${action[0].toUpperCase()}${action.slice(1)}` as keyof ServiceChangeSet['permissions']
            ],
        )
        .map((action) => (
          <button
            key={action}
            type="button"
            disabled={
              busy ||
              !etag ||
              (['promote', 'submit', 'approve'].includes(action) &&
                Boolean(
                  current.stages?.find((stage) => stage.stage === 8)?.blockers
                    ?.length,
                ))
            }
            onClick={() => onAction(action)}
            className={`rounded border px-3 py-2 text-sm disabled:opacity-50 ${action === 'discard' ? 'ml-auto border-rose-700 text-rose-800' : 'border-cyan-700 text-cyan-900'}`}
          >
            {action === 'submit'
              ? 'Submit for review'
              : action === 'reject'
                ? 'Request changes'
                : action === 'retract'
                  ? 'Retract submission'
                  : action === 'discard'
                    ? 'Discard onboarding set'
                    : action === 'promote'
                      ? 'Promote to live'
                      : action[0].toUpperCase() + action.slice(1)}
          </button>
        ))}
    </div>
  );
}
