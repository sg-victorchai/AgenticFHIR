import type { WorkflowDefinition } from '../../services/configuredAssetsService';

export default function AssignedWorkflowSummary({
  name,
  resourceType,
  resourceArticle,
  workflow,
  authoringSource,
  loading,
  error,
  stages,
  primaryPath,
  conditionalRoutes,
  terminalRoutes,
  triggerOperation,
  mappings,
  rulesError,
  detailsOpen,
  canManage,
  canRemove,
  onCommand,
}: {
  name: string;
  resourceType: string;
  resourceArticle: string;
  workflow: WorkflowDefinition | null;
  authoringSource?: string;
  loading: boolean;
  error: string | null;
  stages: number;
  primaryPath: string[];
  conditionalRoutes: { from: string; to: string; condition?: string }[];
  terminalRoutes: string[];
  triggerOperation?: string;
  mappings: { condition: string; stage: string }[];
  rulesError: string | null;
  detailsOpen: boolean;
  canManage: boolean;
  canRemove: boolean;
  onCommand: (command: 'toggle-definition' | 'change' | 'remove') => void;
}) {
  return (
    <div className="space-y-3">
      <div className="w-full border border-slate-200 bg-white p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h4 className="break-words font-semibold text-slate-900">
              {workflow?.title || workflow?.name || name}
              {workflow?.name &&
              workflow?.title &&
              workflow.name !== workflow.title
                ? ` (${workflow.name})`
                : ''}
            </h4>
            {authoringSource === 'platform' && (
              <span className="mt-1 inline-flex rounded bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                Platform workflow
              </span>
            )}
            {authoringSource === 'portal' && (
              <span className="mt-1 inline-flex rounded bg-cyan-50 px-2 py-0.5 text-[10px] font-medium text-cyan-800">
                Portal workflow
              </span>
            )}
          </div>
          <div className="flex w-full min-w-0 flex-wrap items-center justify-start gap-2 sm:w-auto sm:shrink-0 sm:justify-end">
            <span className="basis-full text-xs font-medium text-slate-500 sm:basis-auto">
              {loading
                ? 'Loading steps…'
                : workflow
                  ? `${stages} stages`
                  : 'Workflow details unavailable'}
            </span>
            <button
              type="button"
              aria-expanded={detailsOpen}
              aria-controls="configured-workflow-details"
              onClick={() => onCommand('toggle-definition')}
              className="max-w-full rounded border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              {detailsOpen ? 'Hide definition' : 'View workflow definition'}
            </button>
            {canManage && (
              <>
                <button
                  type="button"
                  onClick={() => onCommand('change')}
                  className="max-w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Change
                </button>
                <button
                  type="button"
                  disabled={!canRemove}
                  title={
                    authoringSource === 'platform'
                      ? 'Platform workflows cannot be removed from the portal.'
                      : 'Remove workflow assignment'
                  }
                  onClick={() => onCommand('remove')}
                  className="max-w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Remove
                </button>
              </>
            )}
          </div>
        </div>
        {workflow && (
          <div className="mt-3 space-y-3">
            {primaryPath.length > 0 && (
              <div>
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  Main path
                </p>
                <p className="break-words font-mono text-xs leading-relaxed text-slate-800 sm:text-sm">
                  {primaryPath.join(' → ')}
                </p>
              </div>
            )}
            {conditionalRoutes.map((route, index) => (
              <p
                key={`conditional-summary-${index}`}
                className="break-words text-xs text-slate-600"
              >
                <span className="font-medium">Conditional:</span> {route.from} →{' '}
                {route.to}
                {route.condition ? ` · ${route.condition}` : ''}
              </p>
            ))}
            {terminalRoutes.length > 0 && (
              <p className="break-words text-xs text-slate-600">
                <span className="font-medium">Cancellation:</span>{' '}
                {terminalRoutes.join(' · ')}
              </p>
            )}
            <div className="border-t border-slate-100 pt-2">
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                When you {triggerOperation || 'CREATE'} {resourceArticle}{' '}
                {resourceType}
              </p>
              {mappings.length > 0 ? (
                <ul className="grid gap-x-5 gap-y-1 sm:grid-cols-2">
                  {mappings.map((mapping, index) => (
                    <li
                      key={`${mapping.condition}-${mapping.stage}-${index}`}
                      className="break-words text-xs text-slate-700"
                    >
                      <code>{mapping.condition}</code>{' '}
                      <span aria-hidden="true">→</span>{' '}
                      <strong>{mapping.stage}</strong>
                    </li>
                  ))}
                </ul>
              ) : rulesError ? (
                <p className="text-xs text-amber-800">
                  Initial-stage routing is unavailable because business rules
                  could not be loaded.
                </p>
              ) : (
                <p className="text-xs text-slate-500">
                  No initial-stage mappings are configured.
                </p>
              )}
            </div>
          </div>
        )}
        {!workflow && error && (
          <p role="alert" className="mt-2 text-xs text-amber-800">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
