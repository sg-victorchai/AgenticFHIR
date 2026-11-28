import { useEffect, useState } from 'react';
import {
  getItemHistory,
  ItemHistoryEntry,
  revertServiceChangeSet,
} from '../../services/itemHistoryService';

export interface ItemHistoryProps {
  itemType: string;
  itemKey: string;
  onOpenChangeSet: (id: string) => void;
}

export function ItemHistory({
  itemType,
  itemKey,
  onOpenChangeSet,
}: ItemHistoryProps) {
  const [history, setHistory] = useState<ItemHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [reverting, setReverting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setHistory([]);
    setError('');
    void getItemHistory(itemType, itemKey)
      .then((entries) => {
        if (active) setHistory(entries);
      })
      .catch((failure: unknown) => {
        if (active)
          setError(
            failure instanceof Error
              ? failure.message
              : 'Unable to load item history.',
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [itemType, itemKey]);

  const revert = async (id: string) => {
    if (
      reverting ||
      !window.confirm(
        'Create an onboarding set to revert this entire change? No live changes will be made until it is promoted.',
      )
    )
      return;
    setReverting(true);
    setError('');
    try {
      const draft = await revertServiceChangeSet(id);
      if (!draft?.serviceChangeSetId)
        throw new Error('The server did not return a draft onboarding set ID.');
      onOpenChangeSet(draft.serviceChangeSetId);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Unable to create a revert draft.',
      );
    } finally {
      setReverting(false);
    }
  };

  return (
    <section className="space-y-4" aria-label="Item history">
      <header className="border-b border-slate-200 pb-3">
        <h2 className="text-xl font-semibold">Item history</h2>
        <p className="break-all text-sm text-slate-600">
          {itemType} · {itemKey}
        </p>
      </header>
      {error && (
        <p
          role="alert"
          className="whitespace-pre-wrap border-l-4 border-rose-500 bg-rose-50 p-3 text-sm text-rose-800"
        >
          {error}
        </p>
      )}
      {loading && (
        <p role="status" className="text-sm text-slate-500">
          Loading history...
        </p>
      )}
      {!loading && !error && history.length === 0 && (
        <p className="text-sm text-slate-500">
          No promotion history for this item.
        </p>
      )}
      {!loading && history.length > 0 && (
        <ol className="divide-y divide-slate-200 border-y border-slate-200">
          {history.map((entry) => (
            <li key={entry.serviceChangeSetId} className="space-y-3 py-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm">
                  <p className="font-medium">
                    {entry.promotedAt} · {entry.origin} · {entry.action}
                  </p>
                  <p className="text-slate-600">
                    By {entry.promotedBy}
                    {entry.reviewedBy
                      ? `, reviewed by ${entry.reviewedBy}`
                      : ''}
                    {entry.origin === 'ADMIN_LIVE' ? ' (live change)' : ''}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={reverting}
                  onClick={() => void revert(entry.serviceChangeSetId)}
                  className="rounded border border-slate-300 px-3 py-2 text-sm disabled:opacity-50"
                >
                  Revert
                </button>
              </div>
              <details>
                <summary className="cursor-pointer text-sm font-medium">
                  Diff
                </summary>
                <div className="mt-2 grid gap-3 md:grid-cols-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-medium">Previous content</h3>
                    <pre className="overflow-auto whitespace-pre-wrap break-all bg-slate-50 p-3 text-xs">
                      {entry.previousContent == null
                        ? 'No previous content'
                        : JSON.stringify(entry.previousContent, null, 2)}
                    </pre>
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-medium">Promoted content</h3>
                    <pre className="overflow-auto whitespace-pre-wrap break-all bg-slate-50 p-3 text-xs">
                      {entry.promotedContent == null
                        ? 'No promoted content'
                        : JSON.stringify(entry.promotedContent, null, 2)}
                    </pre>
                  </div>
                </div>
              </details>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export default ItemHistory;
