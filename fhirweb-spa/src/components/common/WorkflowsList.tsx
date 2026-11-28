import { useEffect, useState } from 'react';
import {
  listConfiguredAssets,
  listSandboxWorkflowDefinitions,
  type ConfiguredAsset,
  type WorkflowDefinition,
} from '../../services/configuredAssetsService';
import type { ChangeSetItem } from '../../services/serviceChangeSetService';

interface WorkflowsListProps {
  changeSetId: string;
  onOpenWorkflow: (id: string) => void;
  items?: ChangeSetItem[];
}

type LoadState =
  | { changeSetId: string; status: 'loading' }
  | { changeSetId: string; status: 'error'; message: string }
  | {
      changeSetId: string;
      status: 'loaded';
      workflows: WorkflowDefinition[];
      assets: ConfiguredAsset[];
    };

export default function WorkflowsList({
  changeSetId,
  onOpenWorkflow,
  items,
}: WorkflowsListProps) {
  const [state, setState] = useState<LoadState>({
    changeSetId,
    status: 'loading',
  });
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showAvailable, setShowAvailable] = useState(false);

  useEffect(() => {
    let active = true;
    if (!changeSetId.trim()) {
      setState({
        changeSetId,
        status: 'error',
        message: 'A sandbox ID is required.',
      });
      return () => {
        active = false;
      };
    }
    setState({ changeSetId, status: 'loading' });
    void Promise.all([
      listSandboxWorkflowDefinitions(changeSetId),
      listConfiguredAssets(changeSetId),
    ])
      .then(([bundle, assets]) => {
        if (active)
          setState({
            changeSetId,
            status: 'loaded',
            workflows: (bundle.entry || []).flatMap((entry) =>
              entry.resource ? [entry.resource] : [],
            ),
            assets,
          });
      })
      .catch((failure: unknown) => {
        if (active)
          setState({
            changeSetId,
            status: 'error',
            message:
              failure instanceof Error
                ? failure.message
                : 'Unable to load workflows.',
          });
      });
    return () => {
      active = false;
    };
  }, [changeSetId]);

  if (state.changeSetId !== changeSetId || state.status === 'loading') {
    return <p role="status">Loading workflows...</p>;
  }
  if (state.status === 'error') {
    return <p role="alert">Unable to load workflows: {state.message}</p>;
  }

  const identifiers = state.workflows.map((workflow) =>
    Array.from(
      new Set(
        (workflow.identifier || []).flatMap((identifier) =>
          identifier.value ? [identifier.value] : [],
        ),
      ),
    ),
  );
  const identifierCounts = new Map<string, number>();
  identifiers.forEach((values) =>
    values.forEach((value) => {
      identifierCounts.set(value, (identifierCounts.get(value) || 0) + 1);
    }),
  );
  const statuses = Array.from(
    new Set(
      state.workflows.flatMap((workflow) =>
        workflow.status ? [workflow.status] : [],
      ),
    ),
  ).sort();
  const query = search.trim().toLowerCase();
  const workflowItems = items?.filter(
    (item) => item.type === 'WORKFLOW_DEFINITION',
  );
  const itemById = new Map(workflowItems?.map((item) => [item.key, item]));
  const missingItems =
    workflowItems?.filter(
      (item) =>
        item.action === 'DELETE' ||
        !state.workflows.some((workflow) => workflow.id === item.key),
    ) || [];
  const visible = state.workflows.flatMap((workflow, index) => {
    const item = workflow.id ? itemById.get(workflow.id) : undefined;
    if (
      workflowItems &&
      (item?.action === 'DELETE' || (showAvailable ? !!item : !item))
    )
      return [];
    const values = identifiers[index];
    const ambiguous = values.some(
      (value) => (identifierCounts.get(value) || 0) > 1,
    );
    const usedBy = state.assets
      .filter(
        (asset) =>
          asset.workflowName &&
          values.includes(asset.workflowName) &&
          identifierCounts.get(asset.workflowName) === 1,
      )
      .map((asset) => asset.resourceType);
    const title = workflow.title || workflow.name || 'Untitled workflow';
    const searchable = [
      title,
      workflow.id,
      ...values,
      workflow.status,
      ...usedBy,
    ]
      .join(' ')
      .toLowerCase();
    return (!statusFilter || workflow.status === statusFilter) &&
      searchable.includes(query)
      ? [{ workflow, index, values, ambiguous, usedBy, title }]
      : [];
  });

  return (
    <section aria-labelledby="workflows-heading" className="space-y-4">
      <h2 id="workflows-heading" className="text-lg font-semibold">
        Workflows
      </h2>
      {workflowItems && (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={showAvailable}
            onChange={(event) => setShowAvailable(event.target.checked)}
          />
          Show other available workflows (read-only)
        </label>
      )}
      <div className="flex flex-wrap gap-3">
        <label className="block text-sm">
          Search workflows
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="mt-1 block w-full rounded border border-slate-300 px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          Status
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="mt-1 block w-full rounded border border-slate-300 px-3 py-2"
          >
            <option value="">All statuses</option>
            {statuses.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </label>
      </div>
      {visible.length === 0 && (showAvailable || !missingItems.length) ? (
        <p>
          {workflowItems && !showAvailable
            ? 'No workflows found in this onboarding set.'
            : 'No workflows found.'}
        </p>
      ) : visible.length > 0 ? (
        <ul className="divide-y divide-slate-200 border-y border-slate-200">
          {visible.map(
            ({ workflow, index, values, ambiguous, usedBy, title }) => (
              <li key={index} className="py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h3 className="min-w-0 break-words font-semibold">{title}</h3>
                  <button
                    type="button"
                    disabled={!workflow.id}
                    onClick={() => {
                      if (workflow.id) onOpenWorkflow(workflow.id);
                    }}
                    aria-label={`Open ${title}`}
                    className="rounded border border-cyan-700 px-3 py-2 text-sm text-cyan-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Open
                  </button>
                </div>
                <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                  <div className="min-w-0">
                    <dt className="font-medium">Identifier</dt>
                    <dd className="break-words">
                      {values.length ? values.join(', ') : 'Not provided'}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-medium">Stages</dt>
                    <dd>{workflow.stage?.length || 0}</dd>
                  </div>
                  <div>
                    <dt className="font-medium">Status</dt>
                    <dd>{workflow.status || 'Not provided'}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="font-medium">Used by assets</dt>
                    <dd className="break-words">
                      {usedBy.length
                        ? usedBy.join(', ')
                        : values.length && !ambiguous
                          ? 'None'
                          : 'Unknown'}
                      {ambiguous ? ' (duplicate identifier)' : ''}
                    </dd>
                  </div>
                </dl>
              </li>
            ),
          )}
        </ul>
      ) : null}
      {workflowItems &&
        !showAvailable &&
        missingItems.map((item) => (
          <div
            key={item.key}
            className="border-b border-slate-200 py-3 text-sm"
          >
            <strong>{item.key}</strong> ·{' '}
            {item.action === 'DELETE'
              ? 'Pending deletion'
              : `${item.action} · Details unavailable in the current workflow list`}
          </div>
        ))}
    </section>
  );
}
