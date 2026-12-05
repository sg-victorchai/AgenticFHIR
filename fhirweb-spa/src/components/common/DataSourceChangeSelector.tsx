import { useEffect, useState } from 'react';
import {
  createServiceChangeSet,
  getServiceChangeSet,
  listServiceChangeSets,
  type ServiceChangeSet,
} from '../../services/serviceChangeSetService';

export default function DataSourceChangeSelector({
  resourceType,
  onSelect,
  onCancel,
}: {
  resourceType: string;
  onSelect: (id: string) => void;
  onCancel: () => void;
}) {
  const [sets, setSets] = useState<
    Array<{ set: ServiceChangeSet; matches: boolean; verified: boolean }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lookupFailed, setLookupFailed] = useState(false);
  const [title, setTitle] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    let active = true;
    void listServiceChangeSets()
      .then(async (items) => {
        const drafts = items.filter(
          (item) =>
            item.status === 'DRAFT' && item.permissions?.canEdit === true,
        );
        const details = await Promise.all(
          drafts.map(async (set) => {
            try {
              const { data } = await getServiceChangeSet(
                set.serviceChangeSetId,
              );
              const matches =
                data.items?.some(
                  (item) =>
                    item.type === 'STORAGE_BINDING' &&
                    item.action !== 'DELETE' &&
                    item.key.split(':').pop() === resourceType,
                ) === true;
              return { set, matches, verified: true };
            } catch {
              return { set, matches: false, verified: false };
            }
          }),
        );
        if (active)
          setSets(
            details.sort(
              (left, right) => Number(right.matches) - Number(left.matches),
            ),
          );
      })
      .catch((failure: unknown) => {
        if (active) {
          setLookupFailed(true);
          setError(
            failure instanceof Error
              ? failure.message
              : 'Unable to load onboarding sets.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [resourceType]);

  const create = async () => {
    if (!title.trim() || creating) return;
    setCreating(true);
    setError('');
    try {
      const { data } = await createServiceChangeSet(title.trim());
      if (!data.serviceChangeSetId)
        throw new Error('The server did not return an onboarding set ID.');
      onSelect(data.serviceChangeSetId);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Unable to create onboarding set.',
      );
      setCreating(false);
    }
  };

  return (
    <section
      aria-label="Choose onboarding set for data source"
      className="mt-3 space-y-3 border-l-4 border-cyan-600 bg-cyan-50 p-3 text-sm"
    >
      <h4 className="font-semibold">Choose an onboarding set</h4>
      {error && (
        <p role="alert" className="text-rose-800">
          {error}
        </p>
      )}
      {loading ? (
        <p role="status">Loading editable onboarding sets...</p>
      ) : lookupFailed ? (
        <button
          type="button"
          className="rounded border border-slate-300 px-3 py-2"
          onClick={onCancel}
        >
          Cancel
        </button>
      ) : (
        <>
          {sets.length ? (
            <ul className="divide-y divide-cyan-100">
              {sets.map(({ set, matches, verified }) => (
                <li
                  key={set.serviceChangeSetId}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <span>
                    {set.title || 'Onboarding set'} · {set.serviceChangeSetId}
                    {matches
                      ? ' · Existing data source change'
                      : !verified
                        ? ' · Changes could not be checked'
                        : ''}
                  </span>
                  <button
                    type="button"
                    className="rounded border border-cyan-700 bg-white px-3 py-1 text-cyan-900"
                    onClick={() => onSelect(set.serviceChangeSetId)}
                  >
                    Use this set
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p>No editable draft sets are available.</p>
          )}
          <label className="block">
            New onboarding set name
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className="mt-1 block w-full rounded border border-slate-300 p-2"
            />
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={!title.trim() || creating}
              onClick={() => void create()}
              className="rounded border border-cyan-700 bg-white px-3 py-2 disabled:opacity-50"
            >
              Create and use set
            </button>
            <button
              type="button"
              onClick={onCancel}
              disabled={creating}
              className="rounded border border-slate-300 px-3 py-2"
            >
              Cancel
            </button>
          </div>
        </>
      )}
    </section>
  );
}
