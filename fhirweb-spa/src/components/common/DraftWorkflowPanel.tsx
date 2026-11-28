import { useEffect, useRef, useState } from 'react';
import {
  assignConfiguredAssetWorkflow,
  listSandboxWorkflowDefinitions,
  type WorkflowDefinition,
} from '../../services/configuredAssetsService';
import {
  getServiceChangeSet,
  type ServiceChangeSet,
} from '../../services/serviceChangeSetService';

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
}: {
  resourceType: string;
  changeSetId: string;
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
  const generation = useRef(0);

  useEffect(() => {
    const current = ++generation.current;
    setAssignment(undefined);
    setSelected('');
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

  return (
    <section className="space-y-4">
      <h3 className="font-semibold">Workflow</h3>
      <p className="border-l-4 border-amber-500 bg-amber-50 p-3 text-sm">
        A workflow assignment alone does not install all lifecycle plugins.
        Verify the initial stage, instance creation and transition guard before
        use.
      </p>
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
      </div>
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
    </section>
  );
}
