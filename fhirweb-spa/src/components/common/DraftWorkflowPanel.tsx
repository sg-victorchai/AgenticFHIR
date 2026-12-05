import { useEffect, useRef, useState } from 'react';
import {
  assignConfiguredAssetWorkflow,
  listSandboxWorkflowDefinitions,
  type AssetBusinessRule,
  type WorkflowDefinition,
} from '../../services/configuredAssetsService';
import {
  getServiceChangeSet,
  type ServiceChangeSet,
} from '../../services/serviceChangeSetService';
import WorkflowOverview from './WorkflowOverview';

function draftAssignment(
  changeSet: ServiceChangeSet,
  resourceType: string,
): string | null {
  if (!Array.isArray(changeSet.items))
    throw new Error('The onboarding set did not include its assignment items.');
  const matches = changeSet.items.filter((item) => {
    if (item.type !== 'WORKFLOW_ASSIGNMENT') return false;
    const content =
      item.action === 'DELETE' ? item.previousContent : item.proposedContent;
    if (!content || typeof content !== 'object' || Array.isArray(content))
      throw new Error('A workflow assignment has unavailable details.');
    return (
      (content as Record<string, unknown>).targetResourceType === resourceType
    );
  });
  if (matches.length > 1)
    throw new Error(
      'Multiple workflow assignments exist for this resource. Review the onboarding set.',
    );
  if (!matches.length || matches[0].action === 'DELETE') return null;
  const content = matches[0].proposedContent as Record<string, unknown>;
  const properties = content.properties;
  const identifier =
    properties && typeof properties === 'object' && !Array.isArray(properties)
      ? (properties as Record<string, unknown>)[
          'workflow-definition-identifier'
        ]
      : undefined;
  if (typeof identifier !== 'string' || !identifier)
    throw new Error(
      'The draft workflow assignment has no workflow identifier.',
    );
  return identifier;
}

export default function DraftWorkflowPanel({
  resourceType,
  changeSetId,
  onChanged,
  onOpenRules,
  onOpenWorkflows,
  rules,
  rulesError,
  rulesLoading,
  canManage = true,
}: {
  resourceType: string;
  changeSetId: string;
  onChanged?: () => void;
  onOpenRules?: () => void;
  onOpenWorkflows?: () => void;
  rules?: AssetBusinessRule[];
  rulesError?: string;
  rulesLoading?: boolean;
  canManage?: boolean;
}) {
  const [workflows, setWorkflows] = useState<WorkflowDefinition[]>([]);
  const [assignment, setAssignment] = useState<string | null | undefined>(
    undefined,
  );
  const [selected, setSelected] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const generation = useRef(0);

  useEffect(() => {
    const current = ++generation.current;
    setAssignment(undefined);
    setSelected('');
    setDetailsOpen(false);
    setWorkflows([]);
    setError('');
    setNotice('');
    setBusy(false);
    void Promise.all([
      getServiceChangeSet(changeSetId),
      listSandboxWorkflowDefinitions(changeSetId),
    ])
      .then(([result, bundle]) => {
        if (generation.current !== current) return;
        const identifier = draftAssignment(result.data, resourceType);
        setAssignment(identifier);
        setSelected(identifier || '');
        setWorkflows(
          (bundle.entry || []).flatMap((entry) =>
            entry.resource ? [entry.resource] : [],
          ),
        );
      })
      .catch((failure: unknown) => {
        if (generation.current === current)
          setError(
            failure instanceof Error
              ? failure.message
              : 'Unable to load workflow assignment.',
          );
      });
    return () => {
      generation.current += 1;
    };
  }, [changeSetId, resourceType, revision]);

  const assign = async () => {
    if (!selected || busy || assignment === undefined) return;
    const current = generation.current;
    setBusy(true);
    setError('');
    setNotice('');
    let submitted = false;
    try {
      await assignConfiguredAssetWorkflow(resourceType, selected, changeSetId);
      submitted = true;
      const result = await getServiceChangeSet(changeSetId);
      if (generation.current !== current) return;
      const identifier = draftAssignment(result.data, resourceType);
      if (identifier !== selected) {
        setAssignment(identifier);
        throw new Error(
          'The assignment was submitted but could not be confirmed in the sandbox. Reload and verify it before continuing.',
        );
      }
      setAssignment(identifier);
      setNotice('Workflow assignment saved to the sandbox.');
      onChanged?.();
    } catch (failure) {
      if (generation.current === current) {
        if (submitted) setAssignment(undefined);
        setError(
          submitted
            ? 'The assignment was submitted but could not be confirmed in the sandbox. Reload and verify it before continuing.'
            : failure instanceof Error
              ? failure.message
              : 'Unable to assign workflow.',
        );
      }
    } finally {
      if (generation.current === current) setBusy(false);
    }
  };

  const assignedWorkflow = workflows.find((workflow) =>
    workflow.identifier?.some((identifier) => identifier.value === assignment),
  );
  const bootstrap = rules?.find(
    (rule) => rule.pluginId === 'workflow-bootstrap' && rule.enabled,
  );
  const initialStages = bootstrap?.properties?.['conditional-initial-stages'];
  const mappings = Array.isArray(initialStages)
    ? initialStages.filter(
        (entry): entry is { condition: string; stage: string } =>
          !!entry &&
          typeof entry === 'object' &&
          typeof entry.condition === 'string' &&
          typeof entry.stage === 'string',
      )
    : [];

  return (
    <section className="space-y-4">
      <h3 className="font-semibold">Workflow</h3>
      <section
        aria-label="Workflow setup checklist"
        className="border-l-4 border-amber-500 bg-amber-50 p-3 text-sm"
      >
        <h4 className="font-semibold">Before using this workflow</h4>
        <p className="mt-1">
          Assignment links the resource to a workflow definition through a
          bootstrap rule. Review the initial-stage settings and other lifecycle
          rules separately before promotion.
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            Initial stage: check how a new {resourceType} selects its starting
            stage.
          </li>
          <li>
            Instance creation: check that a workflow instance is created for the
            resource.
          </li>
          <li>Transition guard: check that stage changes are validated.</li>
        </ul>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
          {onOpenRules && (
            <button
              type="button"
              onClick={onOpenRules}
              className="font-medium text-cyan-800 underline"
            >
              Review business rules
            </button>
          )}
          {onOpenWorkflows && (
            <button
              type="button"
              onClick={onOpenWorkflows}
              className="font-medium text-cyan-800 underline"
            >
              Open workflows &amp; templates
            </button>
          )}
        </div>
        <p className="mt-2 text-xs text-amber-900">
          These checks are not verified automatically here.
        </p>
      </section>
      {error && (
        <p role="alert" className="whitespace-pre-wrap text-sm text-rose-700">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm text-cyan-800">
          {notice}
        </p>
      )}
      <div className="border-y border-slate-200 py-3">
        <h4 className="font-medium">Current assignment</h4>
        {assignment === undefined ? (
          error ? (
            <button
              type="button"
              className="mt-2 text-sm text-cyan-800 underline"
              onClick={() => setRevision((value) => value + 1)}
            >
              Retry
            </button>
          ) : (
            <p className="mt-1 text-sm text-slate-600">Loading assignment...</p>
          )
        ) : assignment === null ? (
          <p className="mt-1 text-sm text-slate-600">
            No workflow assignment in this onboarding set. An existing live
            assignment may still apply.
          </p>
        ) : (
          <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-slate-600">Workflow</dt>
              <dd className="break-words font-medium">
                {assignedWorkflow?.title ||
                  assignedWorkflow?.name ||
                  assignment}
              </dd>
            </div>
            <div>
              <dt className="text-slate-600">Identifier</dt>
              <dd className="break-words font-mono">{assignment}</dd>
            </div>
          </dl>
        )}
        {assignment &&
          (assignedWorkflow ? (
            <div className="mt-3 space-y-3">
              <p className="text-sm text-slate-600">
                {assignedWorkflow.stage?.length ?? 0} stages
              </p>
              {assignedWorkflow.stage?.some((stage) =>
                stage.action?.some(
                  (action) => action.actionType?.toLowerCase() === 'transition',
                ),
              ) && (
                <div>
                  <p className="text-xs font-semibold uppercase text-slate-500">
                    Transitions
                  </p>
                  <ul className="mt-1 space-y-1 text-sm text-slate-700">
                    {assignedWorkflow.stage.flatMap((stage) =>
                      (stage.action ?? [])
                        .filter(
                          (action) =>
                            action.actionType?.toLowerCase() === 'transition',
                        )
                        .flatMap((action, index) => [
                          ...(action.toStage
                            ? [
                                <li
                                  key={`${stage.stageId}-${index}-default`}
                                  className="break-words font-mono"
                                >
                                  {stage.stageId} → {action.toStage}
                                </li>,
                              ]
                            : []),
                          ...(action.conditionalToStage ?? []).map(
                            (route, routeIndex) => (
                              <li
                                key={`${stage.stageId}-${index}-${routeIndex}`}
                                className="break-words"
                              >
                                <span className="font-medium">
                                  Conditional:
                                </span>{' '}
                                {stage.stageId} → {route.toStage}
                                {route.conditionQuery
                                  ? ` · ${route.conditionQuery}`
                                  : ''}
                              </li>
                            ),
                          ),
                        ]),
                    )}
                  </ul>
                </div>
              )}
              <div className="border-t border-slate-100 pt-2">
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Initial stage for {resourceType}
                </p>
                {rulesLoading ? (
                  <p className="mt-1 text-sm text-slate-600">
                    Loading business rules...
                  </p>
                ) : rulesError || !rules ? (
                  <p className="mt-1 text-sm text-amber-800">
                    Initial-stage rules are unavailable.
                  </p>
                ) : mappings.length ? (
                  <ul className="mt-1 space-y-1 text-sm text-slate-700">
                    {mappings.map((mapping, index) => (
                      <li key={index} className="break-words">
                        <code>{mapping.condition}</code> →{' '}
                        <strong>{mapping.stage}</strong>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-sm text-slate-600">
                    No conditional initial-stage mappings found in the loaded
                    rules. Review the business rules for other configuration.
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-expanded={detailsOpen}
                onClick={() => setDetailsOpen((open) => !open)}
                className="rounded border border-slate-300 px-3 py-2 text-sm text-cyan-800"
              >
                {detailsOpen ? 'Hide definition' : 'View workflow definition'}
              </button>
              {detailsOpen && (
                <div className="border-t border-slate-200 pt-4">
                  <WorkflowOverview
                    workflow={{ ...assignedWorkflow }}
                    selectedStage={0}
                  />
                </div>
              )}
            </div>
          ) : (
            <p className="mt-2 text-sm text-amber-800">
              The assigned workflow definition is not available in this sandbox.
              Check the identifier or open workflows &amp; templates.
            </p>
          ))}
      </div>
      {canManage && (
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm">
            Existing workflow
            <select
              value={selected}
              onChange={(event) => setSelected(event.target.value)}
              disabled={busy || assignment === undefined}
              className="mt-1 block max-w-full rounded border border-slate-300 p-2"
            >
              <option value="">Select workflow</option>
              {assignment &&
                !workflows.some(
                  (workflow) => workflow.identifier?.[0]?.value === assignment,
                ) && <option value={assignment}>{assignment}</option>}
              {workflows.map((workflow) =>
                workflow.identifier?.[0]?.value ? (
                  <option
                    key={workflow.id || workflow.identifier[0].value}
                    value={workflow.identifier[0].value}
                  >
                    {workflow.title ||
                      workflow.name ||
                      workflow.identifier[0].value}
                  </option>
                ) : null,
              )}
            </select>
          </label>
          <button
            type="button"
            disabled={
              !selected ||
              selected === assignment ||
              busy ||
              assignment === undefined
            }
            onClick={() => void assign()}
            className="rounded border border-cyan-700 px-3 py-2 text-sm disabled:opacity-50"
          >
            Assign to asset
          </button>
        </div>
      )}
    </section>
  );
}
