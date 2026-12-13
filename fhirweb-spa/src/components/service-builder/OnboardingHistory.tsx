import type { OnboardingSessionSummary } from '../../services/configuredAssetsService';
import { phases } from './onboardingModel';

export type SessionListItem = OnboardingSessionSummary & {
  setTitle?: string;
  resourceTypes?: string[];
  setUnavailable?: boolean;
};
export type SessionHistoryIntent = {
  action: 'open-set' | 'view-asset' | 'resume' | 'abandon';
  session: SessionListItem;
};

function SessionActions({
  item,
  busy,
  onAction,
}: {
  item: SessionListItem;
  busy: boolean;
  onAction: (intent: SessionHistoryIntent) => void;
}) {
  return (
    <>
      {item.serviceChangeSetId && (
        <button
          type="button"
          className="font-medium text-cyan-800 underline"
          onClick={() => onAction({ action: 'open-set', session: item })}
        >
          Open onboarding set
        </button>
      )}
      {item.status === 'COMPLETED' ? (
        <button
          type="button"
          onClick={() => onAction({ action: 'view-asset', session: item })}
          className="font-medium text-cyan-800 underline"
        >
          View asset
        </button>
      ) : item.status !== 'ABANDONED' ? (
        <>
          <button
            type="button"
            disabled={busy}
            onClick={() => onAction({ action: 'resume', session: item })}
            className="font-medium text-cyan-800 underline disabled:opacity-50"
          >
            Resume
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onAction({ action: 'abandon', session: item })}
            className="font-medium text-rose-700 underline disabled:opacity-50"
          >
            Abandon
          </button>
        </>
      ) : (
        <span className="text-slate-400">No actions</span>
      )}
    </>
  );
}

export default function OnboardingHistory({
  sessions,
  busy,
  onAction,
}: {
  sessions: SessionListItem[];
  busy: boolean;
  onAction: (intent: SessionHistoryIntent) => void;
}) {
  if (busy)
    return (
      <p role="status" className="py-6 text-sm text-slate-500">
        Loading sessions…
      </p>
    );
  if (!sessions.length)
    return (
      <p className="py-6 text-sm text-slate-500">No onboarding sessions yet.</p>
    );
  const title = (item: SessionListItem) =>
    item.setTitle || (item.setUnavailable ? 'Unavailable' : 'Not linked');
  const phase = (item: SessionListItem) =>
    item.currentPhase
      ? phases[item.currentPhase - 1] || `Stage ${item.currentPhase}`
      : 'Unavailable';
  const status = (item: SessionListItem) =>
    item.status === 'COMPLETED'
      ? '✓ Complete'
      : item.status === 'ABANDONED'
        ? 'Abandoned'
        : '⏸ In progress';
  const updated = (item: SessionListItem) =>
    item.updatedAt ? new Date(item.updatedAt).toLocaleString() : '—';
  return (
    <>
      <div className="space-y-3 sm:hidden">
        {sessions.map((item) => (
          <article
            key={item.sessionId}
            className="border border-slate-200 bg-white p-3 shadow-sm"
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="min-w-0 break-words text-sm font-semibold text-slate-900">
                {item.entityName || 'Not recorded'}
              </h3>
              <span className="shrink-0 text-xs text-slate-500">
                {item.currentPhase
                  ? `Last reported: ${phase(item)}`
                  : 'Progress unavailable'}
              </span>
            </div>
            <p className="mt-2 text-xs text-slate-600">
              Onboarding set: {title(item)}
              {item.resourceTypes?.length
                ? ` · Resources: ${item.resourceTypes.join(', ')}`
                : ''}
            </p>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
              <span
                className={
                  item.status === 'COMPLETED'
                    ? 'font-medium text-emerald-700'
                    : item.status === 'ABANDONED'
                      ? 'text-slate-500'
                      : 'font-medium text-amber-700'
                }
              >
                {status(item)}
              </span>
              <time className="text-slate-500">{updated(item)}</time>
            </div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 border-t border-slate-100 pt-2 text-sm">
              <SessionActions item={item} busy={busy} onAction={onAction} />
            </div>
          </article>
        ))}
      </div>
      <div className="hidden overflow-x-auto border-y border-slate-200 sm:block">
        <table className="w-full min-w-[700px] text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr>
              {[
                'Primary resource',
                'Onboarding set / resources',
                'Last reported phase',
                'Status',
                'Last updated',
                'Actions',
              ].map((label) => (
                <th key={label} className="px-3 py-2">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sessions.map((item) => (
              <tr key={item.sessionId} className="border-t border-slate-100">
                <td className="px-3 py-3 font-medium">
                  {item.entityName || 'Not recorded'}
                </td>
                <td className="px-3 py-3">
                  {title(item)}
                  {item.resourceTypes?.length ? (
                    <span className="block text-xs text-slate-500">
                      {item.resourceTypes.join(', ')}
                    </span>
                  ) : null}
                </td>
                <td className="px-3 py-3">{phase(item)}</td>
                <td className="px-3 py-3">{status(item)}</td>
                <td className="px-3 py-3">{updated(item)}</td>
                <td className="px-3 py-3">
                  <div className="flex gap-3">
                    <SessionActions
                      item={item}
                      busy={busy}
                      onAction={onAction}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
