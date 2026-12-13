import { reconcilePhases } from './onboardingModel';

export type CompletionIntent =
  | 'view-asset'
  | 'back-to-storage'
  | 'start-update'
  | 'add-rules'
  | 'sessions';

export default function OnboardingCompletion({
  resourceType,
  variant,
  phase,
  alreadyCurrent,
  changes,
  onAction,
}: {
  resourceType: string;
  variant: 'storage' | 'reconcile' | 'new';
  phase: number;
  alreadyCurrent: boolean;
  changes: string[];
  onAction: (intent: CompletionIntent) => void;
}) {
  const buttonClass =
    'rounded border border-emerald-700 bg-white px-3 py-2 text-sm font-semibold text-emerald-900';
  return (
    <div className="border-l-4 border-emerald-600 bg-emerald-50 p-4">
      <h3 className="font-semibold text-emerald-900">
        {variant === 'storage' ? (
          <>
            Storage configuration for {resourceType || 'this asset'} complete.
          </>
        ) : variant === 'reconcile' ? (
          <>
            {resourceType}{' '}
            {alreadyCurrent
              ? 'is already up to date.'
              : `${reconcilePhases[phase - 1]?.label || 'Asset'} updated.`}
          </>
        ) : (
          <>{resourceType || 'Your service asset'} is ready.</>
        )}
      </h3>
      {variant !== 'reconcile' && (
        <p className="mt-1 text-sm text-emerald-800">
          {variant === 'storage'
            ? 'Changes are recorded in the service change set.'
            : 'The onboarding session is complete.'}
        </p>
      )}
      {variant === 'reconcile' && changes.length > 0 && (
        <div className="mt-2 text-sm text-emerald-900">
          <p className="font-medium">Changed:</p>
          <ul className="mt-1 list-disc pl-5">
            {changes.map((change, index) => (
              <li key={`${index}-${change}`}>{change}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() =>
            onAction(variant === 'storage' ? 'back-to-storage' : 'view-asset')
          }
          className={
            variant === 'new'
              ? 'rounded bg-emerald-800 px-3 py-2 text-sm font-semibold text-white'
              : buttonClass
          }
        >
          {variant === 'new'
            ? `View ${resourceType || 'asset'}`
            : `Back to ${resourceType}`}
        </button>
        {variant === 'reconcile' && (
          <button
            type="button"
            onClick={() => onAction('start-update')}
            className="rounded bg-emerald-800 px-3 py-2 text-sm font-semibold text-white"
          >
            Start another update
          </button>
        )}
        {variant === 'new' && (
          <>
            <button
              type="button"
              onClick={() => onAction('add-rules')}
              className={buttonClass}
            >
              Add Business Rules
            </button>
            <button
              type="button"
              onClick={() => onAction('sessions')}
              className="rounded border border-emerald-700 px-3 py-2 text-sm"
            >
              My Sessions
            </button>
          </>
        )}
      </div>
    </div>
  );
}
