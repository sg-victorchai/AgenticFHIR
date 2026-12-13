import type { ServiceChangeSet } from '../../services/serviceChangeSetService';

export type ChangeSetListRow = {
  set: ServiceChangeSet;
  title: string;
  updated: string;
  status: string;
  summary: string;
};

export default function ChangeSetList({
  rows,
  reviewQueue,
  busy,
  onQueue,
  onSelect,
  onDiscard,
}: {
  rows: ChangeSetListRow[];
  reviewQueue: boolean;
  busy: boolean;
  onQueue: (queue: 'all' | 'pending-review') => void;
  onSelect: (id: string) => void;
  onDiscard: (set: ServiceChangeSet) => void;
}) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Onboarding set lists"
          className="flex max-w-full gap-4 border-b border-slate-200"
          onKeyDown={(event) => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key))
              return;
            event.preventDefault();
            const tabs =
              event.currentTarget.querySelectorAll<HTMLButtonElement>(
                '[role="tab"]',
              );
            const nextTab =
              tabs[
                event.key === 'Home'
                  ? 0
                  : event.key === 'End'
                    ? 1
                    : reviewQueue
                      ? 0
                      : 1
              ];
            nextTab?.focus();
            nextTab?.click();
          }}
        >
          {(
            [
              ['all', 'onboarding-sets-tab', 'Onboarding Sets'],
              ['pending-review', 'pending-review-tab', 'Pending review'],
            ] as const
          ).map(([queue, id, label]) => {
            const selected =
              queue === 'pending-review' ? reviewQueue : !reviewQueue;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                id={id}
                aria-controls="onboarding-sets-panel"
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                onClick={() => onQueue(queue)}
                className={`border-b-2 px-1 py-3 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-700 ${selected ? 'border-cyan-600 text-cyan-800' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>
      {!busy && (
        <div
          role="tabpanel"
          id="onboarding-sets-panel"
          aria-labelledby={
            reviewQueue ? 'pending-review-tab' : 'onboarding-sets-tab'
          }
          className="divide-y divide-slate-200 border-y border-slate-200"
        >
          {rows.length ? (
            rows.map(({ set, title, updated, status, summary }) => (
              <div
                key={set.serviceChangeSetId}
                className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 px-2 py-3 hover:bg-slate-50"
              >
                <button
                  type="button"
                  onClick={() => onSelect(set.serviceChangeSetId)}
                  className="min-w-0 flex-1 text-left font-medium"
                >
                  {title}
                  <span className="mt-1 block text-xs font-normal text-slate-600">
                    Updated {updated} · Updated by{' '}
                    {set.updatedBy || set.lastUpdatedBy || 'Not recorded'} ·
                    Created by {set.createdBy || 'Not recorded'}
                  </span>
                  {(set.itemCount ?? set.items?.length ?? 0) > 0 && (
                    <span className="mt-1 block text-xs font-normal text-slate-700">
                      {summary}
                    </span>
                  )}
                </button>
                <span className="shrink-0 text-sm text-slate-600">
                  {status} · {set.itemCount ?? 0}{' '}
                  {set.itemCount === 1 ? 'item' : 'items'}
                </span>
                {set.permissions?.canDiscard && (
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`Delete ${title}`}
                    onClick={() => onDiscard(set)}
                    className="rounded border border-rose-700 px-3 py-1 text-sm text-rose-800 disabled:opacity-50"
                  >
                    Delete
                  </button>
                )}
              </div>
            ))
          ) : (
            <p className="py-5 text-sm text-slate-500">No onboarding sets.</p>
          )}
        </div>
      )}
    </>
  );
}
