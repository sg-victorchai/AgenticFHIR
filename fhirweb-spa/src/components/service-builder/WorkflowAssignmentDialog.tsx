import type { WorkflowDefinition } from '../../services/configuredAssetsService';

export default function WorkflowAssignmentDialog({
  resourceType,
  assigned,
  identifier,
  suggestions,
  loadingSuggestions,
  verified,
  error,
  saving,
  onIdentifier,
  onCommand,
}: {
  resourceType: string;
  assigned: boolean;
  identifier: string;
  suggestions: WorkflowDefinition[];
  loadingSuggestions: boolean;
  verified: WorkflowDefinition | null;
  error: string | null;
  saving: boolean;
  onIdentifier: (identifier: string) => void;
  onCommand: (command: 'close' | 'verify' | 'save') => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="workflow-assignment-title"
        className="h-full w-full max-w-xl overflow-y-auto bg-white p-5 shadow-xl sm:p-7"
      >
        <header className="mb-5 flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-cyan-800">
              {assigned ? 'Change workflow' : 'Assign workflow'}
            </p>
            <h3
              id="workflow-assignment-title"
              className="mt-1 text-xl font-semibold text-slate-900"
            >
              {assigned ? 'Change workflow' : 'Assign workflow'} ·{' '}
              {resourceType}
            </h3>
          </div>
          <button
            type="button"
            aria-label="Close workflow assignment"
            onClick={() => onCommand('close')}
            className="rounded border border-slate-300 px-3 py-2 text-sm hover:bg-slate-50"
          >
            Close
          </button>
        </header>
        <label
          htmlFor="workflow-definition-identifier"
          className="block text-sm font-medium text-slate-800"
        >
          WorkflowDefinition identifier
        </label>
        <input
          id="workflow-definition-identifier"
          list="workflow-definition-options"
          value={identifier}
          onChange={(event) => onIdentifier(event.target.value)}
          placeholder="e.g. patient-visit"
          className="mt-2 w-full rounded border border-slate-300 px-3 py-2 text-sm focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-100"
        />
        <datalist id="workflow-definition-options">
          {suggestions.flatMap((definition) =>
            (definition.identifier || []).flatMap((entry) =>
              entry.value
                ? [
                    <option
                      key={`${entry.system}-${entry.value}`}
                      value={entry.value}
                      label={`${definition.title || definition.name || entry.value} (${definition.stage?.length || 0} stages)`}
                    />,
                  ]
                : [],
            ),
          )}
        </datalist>
        <p className="mt-2 text-xs leading-relaxed text-slate-500">
          Enter the identifier.value of an existing WorkflowDefinition. Verify
          it exists before assigning.
          {loadingSuggestions
            ? ' Loading available workflows…'
            : suggestions.length
              ? ` ${suggestions.length} workflow definitions available.`
              : ''}
        </p>
        {verified && (
          <div className="mt-4 border-l-4 border-emerald-500 bg-emerald-50 p-3 text-sm text-emerald-900">
            <p className="font-semibold">{verified.title || verified.name}</p>
            <p className="mt-1">
              Verified identifier: {identifier.trim()} ·{' '}
              {verified.stage?.length || 0} stages
            </p>
          </div>
        )}
        {error && (
          <p
            role="alert"
            className="mt-4 border-l-4 border-rose-500 bg-rose-50 p-3 text-sm text-rose-800"
          >
            {error}
          </p>
        )}
        <footer className="mt-6 flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={() => onCommand('close')}
            className="rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving || !identifier.trim()}
            onClick={() => onCommand('verify')}
            className="rounded border border-cyan-700 bg-white px-3 py-2 text-sm font-medium text-cyan-800 hover:bg-cyan-50 disabled:opacity-50"
          >
            {verified ? 'Re-verify' : 'Verify'}
          </button>
          <button
            type="button"
            disabled={saving || !verified}
            onClick={() => onCommand('save')}
            className="rounded bg-cyan-800 px-4 py-2 text-sm font-semibold text-white hover:bg-cyan-900 disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </footer>
      </section>
    </div>
  );
}
