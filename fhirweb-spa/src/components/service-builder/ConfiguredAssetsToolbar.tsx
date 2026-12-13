export type CatalogCommand = 'sessions' | 'new-setup' | 'manage-sets';

export default function ConfiguredAssetsToolbar({
  filter,
  count,
  draftResourcesOnly,
  canManage,
  onFilter,
  onCommand,
}: {
  filter: string;
  count: number;
  draftResourcesOnly: boolean;
  canManage: boolean;
  onFilter: (query: string) => void;
  onCommand: (command: CatalogCommand) => void;
}) {
  return (
    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 items-center gap-3 sm:flex-1">
        <input
          aria-label="Filter configured assets"
          placeholder="Filter by resource, source, or workflow..."
          value={filter}
          onChange={(event) => onFilter(event.target.value)}
          className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2.5 text-sm"
        />
        <span className="shrink-0 text-xs text-slate-500">
          {count} {draftResourcesOnly ? 'draft resources' : 'service assets'}
        </span>
      </div>
      {canManage && (
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <button
            type="button"
            onClick={() => onCommand('sessions')}
            className="rounded border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
          >
            View Existing Setups
          </button>
          <button
            type="button"
            onClick={() => onCommand('new-setup')}
            className="rounded bg-cyan-800 px-3 py-2 text-sm font-semibold text-white"
          >
            Start New Setup
          </button>
          <button
            type="button"
            onClick={() => onCommand('manage-sets')}
            className="rounded border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
          >
            Manage Onboarding Sets
          </button>
        </div>
      )}
    </div>
  );
}
