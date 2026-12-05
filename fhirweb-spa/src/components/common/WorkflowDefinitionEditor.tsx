import { useEffect, useRef, useState } from 'react';
import {
  readWorkflowDefinition,
  saveWorkflowDefinition,
  type WorkflowObject,
} from '../../services/workflowEditorService';
import WorkflowOverview from './WorkflowOverview';
import ConfirmationDialog from './ConfirmationDialog';
import FhirWriteEditor, { fhirWriteProblems } from './FhirWriteEditor';
import {
  listOperationGroups,
  type OperationGroupSummary,
} from '../../services/configuredAssetsService';

type Props = {
  changeSetId: string;
  workflowId: string;
  canEdit: boolean;
  onBack: () => void;
  onChanged?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
};

const isObject = (value: unknown): value is WorkflowObject =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const isString = (value: unknown) =>
  value === undefined || typeof value === 'string';
const isObjectArray = (value: unknown): value is WorkflowObject[] =>
  Array.isArray(value) && value.every(isObject);
const same = (left: unknown, right: unknown): boolean => {
  if (Array.isArray(left))
    return (
      Array.isArray(right) &&
      left.length === right.length &&
      left.every((item, index) => same(item, right[index]))
    );
  if (isObject(left))
    return (
      isObject(right) &&
      Object.keys(left).every(
        (key) => key in right && same(left[key], right[key]),
      )
    );
  return left === right;
};
const retained = (
  original: unknown,
  edited: unknown,
  actual: unknown,
): boolean => {
  if (Array.isArray(edited)) return same(edited, actual);
  if (isObject(edited) && isObject(original)) {
    return [
      ...new Set([...Object.keys(original), ...Object.keys(edited)]),
    ].every((key) => {
      if (!(key in edited)) return !isObject(actual) || !(key in actual);
      return retained(
        original[key],
        edited[key],
        isObject(actual) ? actual[key] : undefined,
      );
    });
  }
  return same(edited, actual);
};

const withoutServerVersion = (workflow: WorkflowObject): WorkflowObject => {
  const copy = structuredClone(workflow);
  if (isObjectArray(copy.stage)) {
    for (const stage of copy.stage) {
      if (stage.stageExpression === '') delete stage.stageExpression;
    }
  }
  if (isObject(copy.meta)) {
    delete copy.meta.versionId;
    delete copy.meta.lastUpdated;
    if (!Object.keys(copy.meta).length) delete copy.meta;
  }
  return copy;
};

function validation(workflow: WorkflowObject): string[] {
  if (!isObjectArray(workflow.stage))
    return [
      'Stages cannot be edited because their structure is not supported.',
    ];
  const stages = workflow.stage;
  const errors: string[] = [];
  const ids = stages.map((stage) =>
    typeof stage.stageId === 'string' ? stage.stageId.trim() : '',
  );
  if (ids.some((id) => !id)) errors.push('Every stage needs an ID.');
  if (new Set(ids).size !== ids.length)
    errors.push('Stage IDs must be unique.');
  const actionIds: string[] = [];
  for (const stage of stages) {
    if (stage.stageType === 'approval') {
      const approval = isObject(stage.approvalConfig)
        ? stage.approvalConfig
        : {};
      const assignedTo = approval.assignedTo;
      const onDeadline =
        typeof approval.onDeadline === 'string'
          ? approval.onDeadline.toLowerCase()
          : '';
      for (const [field, label] of [
        ['toStage', 'approval'],
        ['rejectStage', 'rejection'],
      ] as const) {
        if (
          typeof approval[field] !== 'string' ||
          !ids.includes(approval[field] as string)
        )
          errors.push(
            `The approval ${label} destination must be an existing stage.`,
          );
        else if (approval[field] === stage.stageId)
          errors.push(
            `The approval ${label} destination must leave the approval stage.`,
          );
      }
      if (
        !(
          (typeof assignedTo === 'string' && Boolean(assignedTo.trim())) ||
          (isObject(assignedTo) &&
            ['source', 'value'].some((key) => {
              const value = assignedTo[key];
              return typeof value === 'string' && Boolean(value.trim());
            }))
        ) &&
        (!isString(approval.group) || !approval.group?.trim())
      )
        errors.push(
          'An approval stage needs an assigned user or approval group.',
        );
      if (
        onDeadline === 'escalate' &&
        (typeof approval.escalateTo !== 'string' || !approval.escalateTo.trim())
      )
        errors.push(
          'An escalation target is required when the deadline action is Escalate.',
        );
      if (
        onDeadline === 'auto-reject' &&
        (typeof approval.onDeadlineActionId !== 'string' ||
          !(
            isObjectArray(stage.action) &&
            stage.action.some(
              (action) => action.actionId === approval.onDeadlineActionId,
            )
          ))
      )
        errors.push(
          'Select an action on this stage for automatic deadline rejection.',
        );
      if (
        approval.deadlineDuration !== undefined &&
        (typeof approval.deadlineDuration !== 'string' ||
          !/^P(?=\d|T\d)(?:\d+D)?(?:T(?:\d+H)?(?:\d+M)?(?:\d+(?:\.\d+)?S)?)?$/.test(
            approval.deadlineDuration,
          ))
      )
        errors.push(
          'Approval deadline must be an ISO 8601 duration, such as P7D or PT4H.',
        );
    }
    if (stage.action !== undefined && !isObjectArray(stage.action)) {
      errors.push('An action list has an unsupported structure.');
      continue;
    }
    for (const action of (stage.action as WorkflowObject[] | undefined) || []) {
      if (typeof action.actionId === 'string')
        actionIds.push(action.actionId.trim());
      else if (action.actionType === 'transition') actionIds.push('');
      if (action.actionType !== 'transition') continue;
      if (isObjectArray(action.relatedWrites)) {
        for (const write of action.relatedWrites) {
          for (const problem of fhirWriteProblems(write))
            errors.push(
              `Transition ${String(action.actionId || '')}: ${problem}`,
            );
        }
      }
      if (typeof action.toStage !== 'string' || !ids.includes(action.toStage))
        errors.push(
          `Transition ${String(action.actionId || '')} needs an existing target stage.`,
        );
      if (Array.isArray(action.conditionalToStage)) {
        for (const route of action.conditionalToStage) {
          if (!isObject(route)) {
            errors.push(
              `Transition ${String(action.actionId || '')} has an unsupported conditional route.`,
            );
            continue;
          }
          if (typeof route.toStage !== 'string' || !ids.includes(route.toStage))
            errors.push(
              `Transition ${String(action.actionId || '')} has a missing conditional target.`,
            );
          if (isObjectArray(route.relatedWrites)) {
            for (const write of route.relatedWrites) {
              for (const problem of fhirWriteProblems(write))
                errors.push(
                  `Conditional route ${String(route.toStage || '')}: ${problem}`,
                );
            }
          }
        }
      }
    }
  }
  if (actionIds.some((id) => !id)) errors.push('Every transition needs an ID.');
  if (new Set(actionIds).size !== actionIds.length)
    errors.push('Action IDs must be unique.');
  return [...new Set(errors)];
}

const inputClass = 'mt-1 block w-full rounded border border-slate-300 p-2';
const buttonClass =
  'rounded border border-slate-300 px-3 py-1 text-sm disabled:opacity-50';

export default function WorkflowDefinitionEditor({
  changeSetId,
  workflowId,
  canEdit,
  onBack,
  onChanged,
  onDirtyChange,
}: Props) {
  const [workflow, setWorkflow] = useState<WorkflowObject | null>(null);
  const [original, setOriginal] = useState<WorkflowObject | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loadedScope, setLoadedScope] = useState('');
  const [selectedStage, setSelectedStage] = useState(0);
  const [mobileView, setMobileView] = useState<'overview' | 'edit'>('overview');
  const [pendingTransition, setPendingTransition] = useState<{
    stageIndex: number;
    actionIndex: number;
    label: string;
    source: string;
    target: string;
  } | null>(null);
  const [pendingStage, setPendingStage] = useState<number | null>(null);
  const [approvalGroups, setApprovalGroups] = useState<OperationGroupSummary[]>(
    [],
  );
  const [approvalGroupsError, setApprovalGroupsError] = useState('');
  const [assigneeMode, setAssigneeMode] = useState<'user' | 'fhirpath'>('user');
  const [confirmExit, setConfirmExit] = useState(false);
  const scope = JSON.stringify([changeSetId, workflowId]);
  const scopeRef = useRef(scope);
  const generation = useRef(0);
  scopeRef.current = scope;
  const editable = canEdit && !!changeSetId?.trim();
  const selectedStageValue = isObjectArray(workflow?.stage)
    ? workflow.stage[selectedStage]
    : undefined;
  const approvalStageSelected = selectedStageValue?.stageType === 'approval';
  const dirty =
    !!workflow &&
    !!original &&
    JSON.stringify(withoutServerVersion(workflow)) !==
      JSON.stringify(withoutServerVersion(original));

  useEffect(() => {
    onDirtyChange?.(dirty);
    return () => onDirtyChange?.(false);
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    setAssigneeMode('user');
  }, [selectedStage, scope]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  useEffect(() => {
    let active = true;
    generation.current += 1;
    setWorkflow(null);
    setOriginal(null);
    setLoadedScope('');
    setBusy(false);
    setError('');
    setNotice('');
    setSelectedStage(0);
    setMobileView('overview');
    setPendingTransition(null);
    setPendingStage(null);
    setConfirmExit(false);
    if (!changeSetId?.trim()) {
      setError('A service change set is required.');
      return () => {
        active = false;
        generation.current += 1;
      };
    }
    void readWorkflowDefinition(changeSetId, workflowId)
      .then((data) => {
        if (!active) return;
        setWorkflow(data);
        setOriginal(data);
        setLoadedScope(scope);
      })
      .catch((failure: unknown) => {
        if (active)
          setError(
            failure instanceof Error
              ? failure.message
              : 'Unable to load workflow.',
          );
      });
    return () => {
      active = false;
      generation.current += 1;
    };
  }, [changeSetId, workflowId, scope]);

  useEffect(() => {
    if (!approvalStageSelected) return;
    let active = true;
    void listOperationGroups().then(
      (roles) => {
        if (active) {
          if (Array.isArray(roles)) {
            setApprovalGroups(roles);
            setApprovalGroupsError('');
          } else {
            setApprovalGroups([]);
            setApprovalGroupsError(
              'The operation-groups endpoint returned an unexpected response.',
            );
          }
        }
      },
      (failure: unknown) => {
        if (active) {
          setApprovalGroups([]);
          setApprovalGroupsError(
            failure instanceof Error
              ? failure.message
              : 'Unable to load approval groups.',
          );
        }
      },
    );
    return () => {
      active = false;
    };
  }, [approvalStageSelected, selectedStage]);

  const update = (change: (draft: WorkflowObject) => void) =>
    setWorkflow((current) => {
      if (!current || !editable || busy || loadedScope !== scope)
        return current;
      const draft = structuredClone(current);
      change(draft);
      return draft;
    });
  const updateStage = (
    index: number,
    change: (stage: WorkflowObject) => void,
  ) =>
    update((draft) => {
      if (isObjectArray(draft.stage) && draft.stage[index])
        change(draft.stage[index]);
    });
  const updateAction = (
    stageIndex: number,
    actionIndex: number,
    change: (action: WorkflowObject) => void,
  ) =>
    updateStage(stageIndex, (stage) => {
      if (isObjectArray(stage.action) && stage.action[actionIndex])
        change(stage.action[actionIndex]);
    });
  const removeStage = (index: number) => {
    if (!workflow || !isObjectArray(workflow.stage)) return;
    update((draft) => {
      if (isObjectArray(draft.stage)) draft.stage.splice(index, 1);
    });
    setSelectedStage(Math.max(0, Math.min(index, workflow.stage.length - 2)));
  };
  const addStage = () => {
    if (!workflow || !isObjectArray(workflow.stage) || busy || !editable)
      return;
    const newIndex = workflow.stage.length;
    update((draft) => {
      if (isObjectArray(draft.stage)) {
        const ids = new Set(draft.stage.map((stage) => stage.stageId));
        let number = 1;
        while (ids.has(`stage-${number}`)) number += 1;
        draft.stage.push({
          stageId: `stage-${number}`,
          label: '',
          stageExpression: '',
        });
      }
    });
    setSelectedStage(newIndex);
    setMobileView('edit');
  };
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editable || busy || !workflow || !original || loadedScope !== scope)
      return;
    const errors = validation(workflow);
    if (errors.length) {
      setError(errors.join(' '));
      return;
    }
    const requestGeneration = generation.current;
    const isCurrent = () =>
      scopeRef.current === scope && generation.current === requestGeneration;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await saveWorkflowDefinition(changeSetId, workflowId, canEdit, workflow);
      onChanged?.();
      if (!isCurrent()) return;
      try {
        const actual = await readWorkflowDefinition(changeSetId, workflowId);
        if (!isCurrent()) return;
        if (
          !retained(
            withoutServerVersion(original),
            withoutServerVersion(workflow),
            withoutServerVersion(actual),
          )
        )
          setNotice(
            'Warning: the server did not retain all changed fields. Inspect the saved workflow before continuing.',
          );
        else {
          setNotice('Workflow definition saved to the change set.');
          setWorkflow(actual);
          setOriginal(actual);
        }
      } catch (failure) {
        if (!isCurrent()) return;
        setNotice(
          `Warning: the workflow was saved, but read-back failed: ${failure instanceof Error ? failure.message : 'Unable to read workflow.'}`,
        );
      }
    } catch (failure) {
      if (isCurrent())
        setError(
          failure instanceof Error
            ? failure.message
            : 'Unable to save workflow.',
        );
    } finally {
      if (isCurrent()) setBusy(false);
    }
  };

  return (
    <section className="space-y-4">
      <button
        type="button"
        className={buttonClass}
        onClick={() => {
          if (dirty) setConfirmExit(true);
          else onBack();
        }}
      >
        Back
      </button>
      <h2 className="text-lg font-semibold">Workflow definition</h2>
      {dirty && (
        <p className="text-sm font-medium text-amber-800">Unsaved changes</p>
      )}
      {!editable && (
        <p className="text-sm">
          Read only. Editing requires a service change set and permission for a
          known portal-owned workflow.
        </p>
      )}
      {error && (
        <p role="alert" className="whitespace-pre-wrap text-sm text-rose-700">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="whitespace-pre-wrap text-sm text-cyan-800">
          {notice}
        </p>
      )}
      {workflow && loadedScope === scope && (
        <>
          {editable && (
            <div
              className="flex gap-2 lg:hidden"
              role="group"
              aria-label="Workflow view"
            >
              <button
                type="button"
                aria-pressed={mobileView === 'overview'}
                className={buttonClass}
                onClick={() => setMobileView('overview')}
              >
                Overview
              </button>
              <button
                type="button"
                aria-pressed={mobileView === 'edit'}
                className={buttonClass}
                onClick={() => setMobileView('edit')}
              >
                Edit
              </button>
            </div>
          )}
          <div className={editable ? 'grid gap-6 lg:grid-cols-2' : ''}>
            <div
              className={
                editable && mobileView === 'edit' ? 'hidden lg:block' : ''
              }
            >
              <WorkflowOverview
                workflow={workflow}
                selectedStage={selectedStage}
                onSelectStage={
                  editable
                    ? (index) => {
                        setSelectedStage(index);
                        setMobileView('edit');
                      }
                    : undefined
                }
              />
              {!editable && (
                <details className="mt-4">
                  <summary className="cursor-pointer text-sm">
                    Raw workflow definition
                  </summary>
                  <pre className="overflow-auto whitespace-pre-wrap break-words text-xs">
                    {JSON.stringify(workflow, null, 2)}
                  </pre>
                </details>
              )}
            </div>
            {editable && (
              <form
                onSubmit={save}
                className={`min-w-0 space-y-4 border-slate-200 lg:border-l lg:pl-6 ${mobileView === 'overview' ? 'hidden lg:block' : ''}`}
              >
                <h3 className="font-semibold">Edit workflow</h3>
                <label className="block text-sm">
                  Title
                  <input
                    className={inputClass}
                    value={
                      typeof workflow.title === 'string' ? workflow.title : ''
                    }
                    disabled={!editable || busy || !isString(workflow.title)}
                    onChange={(event) =>
                      update((draft) => {
                        draft.title = event.target.value;
                      })
                    }
                  />
                </label>
                {isObjectArray(workflow.stage) ? (
                  workflow.stage.map((stage, stageIndex) =>
                    stageIndex === selectedStage ? (
                      <fieldset
                        key={`${stageIndex}:${String(stage.stageId)}`}
                        className="space-y-3 border-b border-slate-200 pb-4"
                        disabled={!editable || busy}
                      >
                        <legend className="font-semibold">
                          Stage {stageIndex + 1} ·{' '}
                          {typeof stage.label === 'string' && stage.label.trim()
                            ? stage.label
                            : String(stage.stageId || 'New stage')}
                        </legend>
                        <label className="block text-sm">
                          Stage ID
                          <input
                            className={inputClass}
                            value={
                              typeof stage.stageId === 'string'
                                ? stage.stageId
                                : ''
                            }
                            readOnly
                          />
                        </label>
                        <label className="block text-sm">
                          Stage label
                          <input
                            className={inputClass}
                            value={
                              typeof stage.label === 'string' ? stage.label : ''
                            }
                            disabled={!isString(stage.label)}
                            onChange={(event) =>
                              updateStage(stageIndex, (item) => {
                                item.label = event.target.value;
                              })
                            }
                          />
                        </label>
                        <label className="block text-sm">
                          Recognition expression
                          <textarea
                            className={inputClass}
                            value={
                              typeof stage.stageExpression === 'string'
                                ? stage.stageExpression
                                : ''
                            }
                            disabled={!isString(stage.stageExpression)}
                            onChange={(event) =>
                              updateStage(stageIndex, (item) => {
                                item.stageExpression = event.target.value;
                              })
                            }
                          />
                        </label>
                        <label className="block text-sm">
                          <input
                            type="checkbox"
                            checked={
                              isObject(stage.uiHint) &&
                              stage.uiHint.terminal === true
                            }
                            disabled={
                              (stage.uiHint !== undefined &&
                                !isObject(stage.uiHint)) ||
                              (isObject(stage.uiHint) &&
                                stage.uiHint.terminal !== undefined &&
                                typeof stage.uiHint.terminal !== 'boolean')
                            }
                            onChange={(event) =>
                              updateStage(stageIndex, (item) => {
                                item.uiHint = {
                                  ...(isObject(item.uiHint) ? item.uiHint : {}),
                                  terminal: event.target.checked,
                                };
                              })
                            }
                          />{' '}
                          Final stage
                        </label>
                        <label className="block text-sm">
                          Stage type
                          <select
                            className={inputClass}
                            value={
                              stage.stageType === 'approval'
                                ? 'approval'
                                : 'standard'
                            }
                            onChange={(event) =>
                              updateStage(stageIndex, (item) => {
                                if (event.target.value === 'approval') {
                                  item.stageType = 'approval';
                                  item.approvalConfig = {
                                    ...(isObject(item.approvalConfig)
                                      ? item.approvalConfig
                                      : {}),
                                    onDeadline: isObject(item.approvalConfig)
                                      ? item.approvalConfig.onDeadline ||
                                        'notify-only'
                                      : 'notify-only',
                                  };
                                } else {
                                  delete item.stageType;
                                  delete item.approvalConfig;
                                }
                              })
                            }
                          >
                            <option value="standard">Standard</option>
                            <option value="approval">Approval gate</option>
                          </select>
                        </label>
                        {stage.stageType === 'approval' &&
                          (() => {
                            const approval = isObject(stage.approvalConfig)
                              ? stage.approvalConfig
                              : {};
                            const updateApproval = (
                              field: string,
                              value: unknown,
                            ) =>
                              updateStage(stageIndex, (item) => {
                                item.approvalConfig = {
                                  ...(isObject(item.approvalConfig)
                                    ? item.approvalConfig
                                    : {}),
                                  [field]: value,
                                };
                              });
                            return (
                              <section
                                aria-label="Approval gate configuration"
                                className="space-y-3 border-l-4 border-amber-500 bg-amber-50 p-3"
                              >
                                <h3 className="font-semibold">Approval gate</h3>
                                <p className="text-xs text-amber-950">
                                  Transitions remain blocked until an authorized
                                  reviewer acts. Runtime authorization must be
                                  enforced by the server.
                                </p>
                                <div className="grid gap-3 sm:grid-cols-2">
                                  <label className="text-sm">
                                    Assigned to
                                    <div className="mt-1 flex gap-2">
                                      <select
                                        aria-label="Assignee value type"
                                        className="rounded border border-slate-300 p-2"
                                        value={
                                          isObject(approval.assignedTo) &&
                                          typeof approval.assignedTo.source ===
                                            'string'
                                            ? 'fhirpath'
                                            : assigneeMode
                                        }
                                        onChange={(event) =>
                                          setAssigneeMode(
                                            event.target.value as
                                              | 'user'
                                              | 'fhirpath',
                                          )
                                        }
                                      >
                                        <option value="user">User ID</option>
                                        <option value="fhirpath">
                                          FHIRPath
                                        </option>
                                      </select>
                                      <input
                                        aria-label="Assigned user or FHIRPath"
                                        className={inputClass}
                                        value={
                                          isObject(approval.assignedTo)
                                            ? String(
                                                approval.assignedTo[
                                                  assigneeMode === 'fhirpath'
                                                    ? 'source'
                                                    : 'value'
                                                ] || '',
                                              )
                                            : typeof approval.assignedTo ===
                                                'string'
                                              ? approval.assignedTo
                                              : ''
                                        }
                                        placeholder={
                                          assigneeMode === 'user'
                                            ? 'practitioner-abc'
                                            : 'resource.requester.reference'
                                        }
                                        onChange={(event) =>
                                          updateApproval('assignedTo', {
                                            [assigneeMode === 'fhirpath'
                                              ? 'source'
                                              : 'value']: event.target.value,
                                          })
                                        }
                                      />
                                    </div>
                                    {assigneeMode === 'fhirpath' && (
                                      <span className="mt-1 block text-xs text-slate-600">
                                        This editor stores the expression as a
                                        string for the current backend contract.
                                        The spec also documents an object form;
                                        confirm backend support before changing
                                        the serialized shape.
                                      </span>
                                    )}
                                  </label>
                                  <label className="text-sm">
                                    Approval group
                                    <select
                                      className={inputClass}
                                      value={
                                        typeof approval.group === 'string'
                                          ? approval.group
                                          : ''
                                      }
                                      onChange={(event) =>
                                        updateApproval(
                                          'group',
                                          event.target.value || undefined,
                                        )
                                      }
                                    >
                                      <option value="">No group</option>
                                      {typeof approval.group === 'string' &&
                                        !approvalGroups.some(
                                          (group) =>
                                            group.groupCode === approval.group,
                                        ) && (
                                          <option value={approval.group}>
                                            {approval.group} (current)
                                          </option>
                                        )}
                                      {approvalGroups.map((group) => (
                                        <option
                                          key={group.groupCode}
                                          value={group.groupCode}
                                        >
                                          {group.displayName || group.groupCode}
                                        </option>
                                      ))}
                                    </select>
                                    {approvalGroupsError && (
                                      <span
                                        role="status"
                                        className="mt-1 block text-xs text-amber-900"
                                      >
                                        Could not load operation groups:{' '}
                                        {approvalGroupsError}. Current group
                                        codes are preserved.
                                      </span>
                                    )}
                                    {!approvalGroups.length &&
                                      !approvalGroupsError && (
                                        <span className="mt-1 block text-xs text-slate-600">
                                          No operation groups found for this
                                          tenant.
                                        </span>
                                      )}
                                  </label>
                                  <label className="text-sm">
                                    Approve to stage
                                    <select
                                      required
                                      className={inputClass}
                                      value={
                                        typeof approval.toStage === 'string'
                                          ? approval.toStage
                                          : ''
                                      }
                                      onChange={(event) =>
                                        updateApproval(
                                          'toStage',
                                          event.target.value,
                                        )
                                      }
                                    >
                                      <option value="">Select stage</option>
                                      {(isObjectArray(workflow.stage)
                                        ? workflow.stage
                                        : []
                                      ).map((candidate, candidateIndex) => (
                                        <option
                                          key={candidateIndex}
                                          value={String(
                                            candidate.stageId || '',
                                          )}
                                        >
                                          {String(
                                            candidate.label ||
                                              candidate.stageId ||
                                              `Stage ${candidateIndex + 1}`,
                                          )}
                                        </option>
                                      ))}
                                    </select>
                                  </label>
                                  <label className="text-sm">
                                    Reject to stage
                                    <select
                                      required
                                      className={inputClass}
                                      value={
                                        typeof approval.rejectStage === 'string'
                                          ? approval.rejectStage
                                          : ''
                                      }
                                      onChange={(event) =>
                                        updateApproval(
                                          'rejectStage',
                                          event.target.value,
                                        )
                                      }
                                    >
                                      <option value="">Select stage</option>
                                      {(isObjectArray(workflow.stage)
                                        ? workflow.stage
                                        : []
                                      ).map((candidate, candidateIndex) => (
                                        <option
                                          key={candidateIndex}
                                          value={String(
                                            candidate.stageId || '',
                                          )}
                                        >
                                          {String(
                                            candidate.label ||
                                              candidate.stageId ||
                                              `Stage ${candidateIndex + 1}`,
                                          )}
                                        </option>
                                      ))}
                                    </select>
                                  </label>
                                  <label className="text-sm">
                                    Deadline duration
                                    <input
                                      className={inputClass}
                                      value={
                                        typeof approval.deadlineDuration ===
                                        'string'
                                          ? approval.deadlineDuration
                                          : ''
                                      }
                                      placeholder="P7D or PT4H"
                                      onChange={(event) =>
                                        updateApproval(
                                          'deadlineDuration',
                                          event.target.value || undefined,
                                        )
                                      }
                                    />
                                  </label>
                                  <label className="text-sm">
                                    On deadline
                                    <select
                                      className={inputClass}
                                      value={
                                        typeof approval.onDeadline === 'string'
                                          ? approval.onDeadline.toLowerCase()
                                          : 'notify-only'
                                      }
                                      onChange={(event) =>
                                        updateApproval(
                                          'onDeadline',
                                          event.target.value,
                                        )
                                      }
                                    >
                                      <option value="notify-only">
                                        Notify only
                                      </option>
                                      <option value="escalate">Escalate</option>
                                      <option value="auto-reject">
                                        Auto-reject
                                      </option>
                                    </select>
                                  </label>
                                  {typeof approval.onDeadline === 'string' &&
                                    approval.onDeadline.toLowerCase() ===
                                      'auto-reject' && (
                                      <label className="text-sm">
                                        Action to fire on deadline
                                        <select
                                          required
                                          className={inputClass}
                                          value={
                                            typeof approval.onDeadlineActionId ===
                                            'string'
                                              ? approval.onDeadlineActionId
                                              : ''
                                          }
                                          onChange={(event) =>
                                            updateApproval(
                                              'onDeadlineActionId',
                                              event.target.value,
                                            )
                                          }
                                        >
                                          <option value="">
                                            Select action
                                          </option>
                                          {(isObjectArray(stage.action)
                                            ? stage.action
                                            : []
                                          ).map(
                                            (action) =>
                                              typeof action.actionId ===
                                                'string' && (
                                                <option
                                                  key={action.actionId}
                                                  value={action.actionId}
                                                >
                                                  {String(
                                                    action.label ||
                                                      action.actionId,
                                                  )}
                                                </option>
                                              ),
                                          )}
                                        </select>
                                      </label>
                                    )}
                                  <label className="flex items-center gap-2 text-sm sm:col-span-2">
                                    <input
                                      type="checkbox"
                                      checked={approval.allowComment !== false}
                                      onChange={(event) =>
                                        updateApproval(
                                          'allowComment',
                                          event.target.checked,
                                        )
                                      }
                                    />
                                    Allow approver comments
                                  </label>
                                  {typeof approval.onDeadline === 'string' &&
                                    approval.onDeadline.toLowerCase() ===
                                      'escalate' && (
                                      <label className="text-sm sm:col-span-2">
                                        Escalate to operation group
                                        <select
                                          required
                                          className={inputClass}
                                          value={
                                            typeof approval.escalateTo ===
                                            'string'
                                              ? approval.escalateTo
                                              : ''
                                          }
                                          onChange={(event) =>
                                            updateApproval(
                                              'escalateTo',
                                              event.target.value,
                                            )
                                          }
                                        >
                                          <option value="">
                                            Select operation group
                                          </option>
                                          {typeof approval.escalateTo ===
                                            'string' &&
                                            !approvalGroups.some(
                                              (group) =>
                                                group.groupCode ===
                                                approval.escalateTo,
                                            ) && (
                                              <option
                                                value={approval.escalateTo}
                                              >
                                                {approval.escalateTo} (current)
                                              </option>
                                            )}
                                          {approvalGroups.map((group) => (
                                            <option
                                              key={group.groupCode}
                                              value={group.groupCode}
                                            >
                                              {group.displayName ||
                                                group.groupCode}
                                            </option>
                                          ))}
                                        </select>
                                      </label>
                                    )}
                                </div>
                                <p className="text-xs text-slate-600">
                                  A group selection does not itself enforce
                                  membership. Confirm server-side approval
                                  authorization before enabling this gate in
                                  production.
                                </p>
                              </section>
                            );
                          })()}
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            className={buttonClass}
                            onClick={addStage}
                          >
                            Add stage
                          </button>
                          <button
                            type="button"
                            className={buttonClass}
                            disabled={stageIndex === 0}
                            onClick={() => {
                              update((draft) => {
                                if (isObjectArray(draft.stage))
                                  [
                                    draft.stage[stageIndex - 1],
                                    draft.stage[stageIndex],
                                  ] = [
                                    draft.stage[stageIndex],
                                    draft.stage[stageIndex - 1],
                                  ];
                              });
                              setSelectedStage(stageIndex - 1);
                            }}
                          >
                            Move stage up
                          </button>
                          <button
                            type="button"
                            className={buttonClass}
                            disabled={
                              stageIndex ===
                              (workflow.stage as WorkflowObject[]).length - 1
                            }
                            onClick={() => {
                              update((draft) => {
                                if (isObjectArray(draft.stage))
                                  [
                                    draft.stage[stageIndex + 1],
                                    draft.stage[stageIndex],
                                  ] = [
                                    draft.stage[stageIndex],
                                    draft.stage[stageIndex + 1],
                                  ];
                              });
                              setSelectedStage(stageIndex + 1);
                            }}
                          >
                            Move stage down
                          </button>
                          <button
                            type="button"
                            className={buttonClass}
                            onClick={() => setPendingStage(stageIndex)}
                          >
                            Remove stage
                          </button>
                        </div>
                        <h3 className="font-medium">Actions</h3>
                        {isObjectArray(stage.action) &&
                          stage.action.map((action, actionIndex) =>
                            action.actionType === 'transition' ? (
                              <div
                                key={actionIndex}
                                className="space-y-2 border-l-2 border-slate-300 pl-3"
                              >
                                <h4 className="text-sm font-semibold">
                                  Transition {actionIndex + 1}
                                </h4>
                                {(
                                  [
                                    ['actionId', 'Transition ID'],
                                    ['label', 'Transition label'],
                                    ['toStage', 'Target stage ID'],
                                  ] as const
                                ).map(([field, label]) => (
                                  <label key={field} className="block text-sm">
                                    {label}
                                    <input
                                      className={inputClass}
                                      value={
                                        typeof action[field] === 'string'
                                          ? (action[field] as string)
                                          : ''
                                      }
                                      disabled={!isString(action[field])}
                                      onChange={(event) =>
                                        updateAction(
                                          stageIndex,
                                          actionIndex,
                                          (item) => {
                                            item[field] = event.target.value;
                                          },
                                        )
                                      }
                                    />
                                  </label>
                                ))}
                                <div className="space-y-2">
                                  <h5 className="text-sm font-medium">
                                    Required roles
                                  </h5>
                                  {Array.isArray(action.requiredRole) &&
                                    action.requiredRole.every(
                                      (role) => typeof role === 'string',
                                    ) &&
                                    action.requiredRole.map(
                                      (role, roleIndex) => (
                                        <div
                                          key={roleIndex}
                                          className="flex items-end gap-2"
                                        >
                                          <label className="block flex-1 text-sm">
                                            Role {roleIndex + 1}
                                            <input
                                              className={inputClass}
                                              value={role}
                                              onChange={(event) =>
                                                updateAction(
                                                  stageIndex,
                                                  actionIndex,
                                                  (item) => {
                                                    if (
                                                      Array.isArray(
                                                        item.requiredRole,
                                                      )
                                                    )
                                                      item.requiredRole[
                                                        roleIndex
                                                      ] = event.target.value;
                                                  },
                                                )
                                              }
                                            />
                                          </label>
                                          <button
                                            type="button"
                                            className={buttonClass}
                                            onClick={() =>
                                              updateAction(
                                                stageIndex,
                                                actionIndex,
                                                (item) => {
                                                  if (
                                                    Array.isArray(
                                                      item.requiredRole,
                                                    )
                                                  )
                                                    item.requiredRole.splice(
                                                      roleIndex,
                                                      1,
                                                    );
                                                },
                                              )
                                            }
                                          >
                                            Remove role
                                          </button>
                                        </div>
                                      ),
                                    )}
                                  {(action.requiredRole === undefined ||
                                    (Array.isArray(action.requiredRole) &&
                                      action.requiredRole.every(
                                        (role) => typeof role === 'string',
                                      ))) && (
                                    <button
                                      type="button"
                                      className={buttonClass}
                                      onClick={() =>
                                        updateAction(
                                          stageIndex,
                                          actionIndex,
                                          (item) => {
                                            item.requiredRole = [
                                              ...(Array.isArray(
                                                item.requiredRole,
                                              )
                                                ? item.requiredRole
                                                : []),
                                              '',
                                            ];
                                          },
                                        )
                                      }
                                    >
                                      Add role
                                    </button>
                                  )}
                                </div>
                                <h5 className="text-sm font-medium">
                                  FHIRPath mutations
                                </h5>
                                {isObjectArray(action.fhirMutation) &&
                                  action.fhirMutation.map(
                                    (mutation, mutationIndex) =>
                                      mutation.mutationType === 'fhirpath' &&
                                      isString(mutation.expression) ? (
                                        <label
                                          key={mutationIndex}
                                          className="block text-sm"
                                        >
                                          Mutation {mutationIndex + 1}
                                          <textarea
                                            className={inputClass}
                                            value={
                                              typeof mutation.expression ===
                                              'string'
                                                ? mutation.expression
                                                : ''
                                            }
                                            onChange={(event) =>
                                              updateAction(
                                                stageIndex,
                                                actionIndex,
                                                (item) => {
                                                  if (
                                                    isObjectArray(
                                                      item.fhirMutation,
                                                    )
                                                  )
                                                    item.fhirMutation[
                                                      mutationIndex
                                                    ].expression =
                                                      event.target.value;
                                                },
                                              )
                                            }
                                          />
                                        </label>
                                      ) : (
                                        <pre
                                          key={mutationIndex}
                                          className="overflow-auto text-xs"
                                        >
                                          {JSON.stringify(mutation, null, 2)}
                                        </pre>
                                      ),
                                  )}
                                {(action.fhirMutation === undefined ||
                                  isObjectArray(action.fhirMutation)) && (
                                  <button
                                    type="button"
                                    className={buttonClass}
                                    onClick={() =>
                                      updateAction(
                                        stageIndex,
                                        actionIndex,
                                        (item) => {
                                          const mutations = isObjectArray(
                                            item.fhirMutation,
                                          )
                                            ? item.fhirMutation
                                            : [];
                                          const numbers = mutations.map(
                                            (mutation) =>
                                              typeof mutation.sequenceNumber ===
                                              'number'
                                                ? mutation.sequenceNumber
                                                : 0,
                                          );
                                          item.fhirMutation = [
                                            ...mutations,
                                            {
                                              sequenceNumber:
                                                Math.max(0, ...numbers) + 1,
                                              mutationType: 'fhirpath',
                                              expression: '',
                                            },
                                          ];
                                        },
                                      )
                                    }
                                  >
                                    Add mutation
                                  </button>
                                )}
                                <div className="space-y-2 border-t border-slate-200 pt-3">
                                  <h5 className="text-sm font-medium">
                                    Also writes
                                  </h5>
                                  {isObjectArray(action.relatedWrites) &&
                                    action.relatedWrites.map(
                                      (write, writeIndex) => (
                                        <div
                                          key={writeIndex}
                                          className="space-y-2"
                                        >
                                          <FhirWriteEditor
                                            value={write}
                                            onChange={(value) =>
                                              updateAction(
                                                stageIndex,
                                                actionIndex,
                                                (item) => {
                                                  if (
                                                    isObjectArray(
                                                      item.relatedWrites,
                                                    )
                                                  )
                                                    item.relatedWrites[
                                                      writeIndex
                                                    ] = value;
                                                },
                                              )
                                            }
                                          />
                                          <button
                                            type="button"
                                            className={buttonClass}
                                            onClick={() =>
                                              updateAction(
                                                stageIndex,
                                                actionIndex,
                                                (item) => {
                                                  if (
                                                    isObjectArray(
                                                      item.relatedWrites,
                                                    )
                                                  )
                                                    item.relatedWrites.splice(
                                                      writeIndex,
                                                      1,
                                                    );
                                                },
                                              )
                                            }
                                          >
                                            Remove write
                                          </button>
                                        </div>
                                      ),
                                    )}
                                  {(action.relatedWrites === undefined ||
                                    isObjectArray(action.relatedWrites)) && (
                                    <button
                                      type="button"
                                      className={buttonClass}
                                      onClick={() =>
                                        updateAction(
                                          stageIndex,
                                          actionIndex,
                                          (item) => {
                                            item.relatedWrites = [
                                              ...(isObjectArray(
                                                item.relatedWrites,
                                              )
                                                ? item.relatedWrites
                                                : []),
                                              {
                                                resourceType: '',
                                                operation: 'create',
                                                mapping: [],
                                              },
                                            ];
                                          },
                                        )
                                      }
                                    >
                                      Add write
                                    </button>
                                  )}
                                </div>
                                <div className="space-y-3 border-t border-slate-200 pt-3">
                                  <h5 className="text-sm font-medium">
                                    Conditional routes
                                  </h5>
                                  {isObjectArray(action.conditionalToStage) &&
                                    action.conditionalToStage.map(
                                      (route, routeIndex) => (
                                        <fieldset
                                          key={routeIndex}
                                          className="space-y-3 border-l-2 border-amber-300 pl-3"
                                        >
                                          <legend className="text-sm font-medium">
                                            If route {routeIndex + 1}
                                          </legend>
                                          <label className="block text-sm">
                                            Condition query
                                            <input
                                              required
                                              className={inputClass}
                                              value={
                                                typeof route.conditionQuery ===
                                                'string'
                                                  ? route.conditionQuery
                                                  : ''
                                              }
                                              onChange={(event) =>
                                                updateAction(
                                                  stageIndex,
                                                  actionIndex,
                                                  (item) => {
                                                    if (
                                                      isObjectArray(
                                                        item.conditionalToStage,
                                                      )
                                                    )
                                                      item.conditionalToStage[
                                                        routeIndex
                                                      ].conditionQuery =
                                                        event.target.value;
                                                  },
                                                )
                                              }
                                            />
                                          </label>
                                          <label className="block text-sm">
                                            Go to stage
                                            <select
                                              required
                                              className={inputClass}
                                              value={
                                                typeof route.toStage ===
                                                'string'
                                                  ? route.toStage
                                                  : ''
                                              }
                                              onChange={(event) =>
                                                updateAction(
                                                  stageIndex,
                                                  actionIndex,
                                                  (item) => {
                                                    if (
                                                      isObjectArray(
                                                        item.conditionalToStage,
                                                      )
                                                    )
                                                      item.conditionalToStage[
                                                        routeIndex
                                                      ].toStage =
                                                        event.target.value;
                                                  },
                                                )
                                              }
                                            >
                                              <option value="">
                                                Select stage
                                              </option>
                                              {(isObjectArray(workflow.stage)
                                                ? workflow.stage
                                                : []
                                              ).map(
                                                (candidate, candidateIndex) => (
                                                  <option
                                                    key={candidateIndex}
                                                    value={String(
                                                      candidate.stageId || '',
                                                    )}
                                                  >
                                                    {String(
                                                      candidate.label ||
                                                        candidate.stageId ||
                                                        `Stage ${candidateIndex + 1}`,
                                                    )}
                                                  </option>
                                                ),
                                              )}
                                            </select>
                                          </label>
                                          <div className="space-y-2">
                                            <h6 className="text-sm font-medium">
                                              What changes on this branch
                                            </h6>
                                            {isObjectArray(
                                              route.fhirMutation,
                                            ) &&
                                              route.fhirMutation.map(
                                                (mutation, mutationIndex) => (
                                                  <div
                                                    key={mutationIndex}
                                                    className="space-y-1"
                                                  >
                                                    {mutation.mutationType ===
                                                      'fhirpath' &&
                                                    typeof mutation.expression ===
                                                      'string' ? (
                                                      <label className="block text-sm">
                                                        Branch mutation{' '}
                                                        {mutationIndex + 1}
                                                        <textarea
                                                          className={inputClass}
                                                          value={
                                                            mutation.expression
                                                          }
                                                          onChange={(event) =>
                                                            updateAction(
                                                              stageIndex,
                                                              actionIndex,
                                                              (item) => {
                                                                if (
                                                                  isObjectArray(
                                                                    item.conditionalToStage,
                                                                  ) &&
                                                                  isObjectArray(
                                                                    item
                                                                      .conditionalToStage[
                                                                      routeIndex
                                                                    ]
                                                                      .fhirMutation,
                                                                  )
                                                                )
                                                                  item.conditionalToStage[
                                                                    routeIndex
                                                                  ].fhirMutation[
                                                                    mutationIndex
                                                                  ].expression =
                                                                    event.target.value;
                                                              },
                                                            )
                                                          }
                                                        />
                                                      </label>
                                                    ) : (
                                                      <pre className="overflow-auto text-xs">
                                                        {JSON.stringify(
                                                          mutation,
                                                          null,
                                                          2,
                                                        )}
                                                      </pre>
                                                    )}
                                                    <button
                                                      type="button"
                                                      className="text-xs text-rose-800 underline"
                                                      onClick={() =>
                                                        updateAction(
                                                          stageIndex,
                                                          actionIndex,
                                                          (item) => {
                                                            if (
                                                              isObjectArray(
                                                                item.conditionalToStage,
                                                              ) &&
                                                              isObjectArray(
                                                                item
                                                                  .conditionalToStage[
                                                                  routeIndex
                                                                ].fhirMutation,
                                                              )
                                                            )
                                                              item.conditionalToStage[
                                                                routeIndex
                                                              ].fhirMutation.splice(
                                                                mutationIndex,
                                                                1,
                                                              );
                                                          },
                                                        )
                                                      }
                                                    >
                                                      Remove branch mutation
                                                    </button>
                                                  </div>
                                                ),
                                              )}
                                            {(route.fhirMutation ===
                                              undefined ||
                                              isObjectArray(
                                                route.fhirMutation,
                                              )) && (
                                              <button
                                                type="button"
                                                className={buttonClass}
                                                onClick={() =>
                                                  updateAction(
                                                    stageIndex,
                                                    actionIndex,
                                                    (item) => {
                                                      if (
                                                        isObjectArray(
                                                          item.conditionalToStage,
                                                        )
                                                      ) {
                                                        const mutations =
                                                          isObjectArray(
                                                            item
                                                              .conditionalToStage[
                                                              routeIndex
                                                            ].fhirMutation,
                                                          )
                                                            ? item
                                                                .conditionalToStage[
                                                                routeIndex
                                                              ].fhirMutation
                                                            : [];
                                                        const numbers =
                                                          mutations.map(
                                                            (mutation) =>
                                                              typeof mutation.sequenceNumber ===
                                                              'number'
                                                                ? mutation.sequenceNumber
                                                                : 0,
                                                          );
                                                        item.conditionalToStage[
                                                          routeIndex
                                                        ].fhirMutation = [
                                                          ...mutations,
                                                          {
                                                            sequenceNumber:
                                                              Math.max(
                                                                0,
                                                                ...numbers,
                                                              ) + 1,
                                                            mutationType:
                                                              'fhirpath',
                                                            expression: '',
                                                          },
                                                        ];
                                                      }
                                                    },
                                                  )
                                                }
                                              >
                                                Add branch mutation
                                              </button>
                                            )}
                                          </div>
                                          <div className="space-y-2">
                                            <h6 className="text-sm font-medium">
                                              Also writes for this branch
                                            </h6>
                                            {isObjectArray(
                                              route.relatedWrites,
                                            ) &&
                                              route.relatedWrites.map(
                                                (write, writeIndex) => (
                                                  <div
                                                    key={writeIndex}
                                                    className="space-y-2"
                                                  >
                                                    <FhirWriteEditor
                                                      value={write}
                                                      onChange={(next) =>
                                                        updateAction(
                                                          stageIndex,
                                                          actionIndex,
                                                          (item) => {
                                                            if (
                                                              isObjectArray(
                                                                item.conditionalToStage,
                                                              ) &&
                                                              isObjectArray(
                                                                item
                                                                  .conditionalToStage[
                                                                  routeIndex
                                                                ].relatedWrites,
                                                              )
                                                            )
                                                              item.conditionalToStage[
                                                                routeIndex
                                                              ].relatedWrites[
                                                                writeIndex
                                                              ] = next;
                                                          },
                                                        )
                                                      }
                                                    />
                                                    <button
                                                      type="button"
                                                      className={buttonClass}
                                                      onClick={() =>
                                                        updateAction(
                                                          stageIndex,
                                                          actionIndex,
                                                          (item) => {
                                                            if (
                                                              isObjectArray(
                                                                item.conditionalToStage,
                                                              ) &&
                                                              isObjectArray(
                                                                item
                                                                  .conditionalToStage[
                                                                  routeIndex
                                                                ].relatedWrites,
                                                              )
                                                            )
                                                              item.conditionalToStage[
                                                                routeIndex
                                                              ].relatedWrites.splice(
                                                                writeIndex,
                                                                1,
                                                              );
                                                          },
                                                        )
                                                      }
                                                    >
                                                      Remove branch write
                                                    </button>
                                                  </div>
                                                ),
                                              )}
                                            {(route.relatedWrites ===
                                              undefined ||
                                              isObjectArray(
                                                route.relatedWrites,
                                              )) && (
                                              <button
                                                type="button"
                                                className={buttonClass}
                                                onClick={() =>
                                                  updateAction(
                                                    stageIndex,
                                                    actionIndex,
                                                    (item) => {
                                                      if (
                                                        isObjectArray(
                                                          item.conditionalToStage,
                                                        )
                                                      )
                                                        item.conditionalToStage[
                                                          routeIndex
                                                        ].relatedWrites = [
                                                          ...(isObjectArray(
                                                            item
                                                              .conditionalToStage[
                                                              routeIndex
                                                            ].relatedWrites,
                                                          )
                                                            ? item
                                                                .conditionalToStage[
                                                                routeIndex
                                                              ].relatedWrites
                                                            : []),
                                                          {
                                                            resourceType: '',
                                                            operation: 'create',
                                                            mapping: [],
                                                          },
                                                        ];
                                                    },
                                                  )
                                                }
                                              >
                                                Add branch write
                                              </button>
                                            )}
                                          </div>
                                          <button
                                            type="button"
                                            className="text-sm text-rose-800 underline"
                                            onClick={() =>
                                              updateAction(
                                                stageIndex,
                                                actionIndex,
                                                (item) => {
                                                  if (
                                                    Array.isArray(
                                                      item.conditionalToStage,
                                                    )
                                                  )
                                                    item.conditionalToStage.splice(
                                                      routeIndex,
                                                      1,
                                                    );
                                                },
                                              )
                                            }
                                          >
                                            Remove conditional route
                                          </button>
                                        </fieldset>
                                      ),
                                    )}
                                  {(action.conditionalToStage === undefined ||
                                    isObjectArray(
                                      action.conditionalToStage,
                                    )) && (
                                    <button
                                      type="button"
                                      className={buttonClass}
                                      onClick={() =>
                                        updateAction(
                                          stageIndex,
                                          actionIndex,
                                          (item) => {
                                            item.conditionalToStage = [
                                              ...(isObjectArray(
                                                item.conditionalToStage,
                                              )
                                                ? item.conditionalToStage
                                                : []),
                                              {
                                                conditionQuery: '',
                                                toStage: '',
                                                relatedWrites: [],
                                              },
                                            ];
                                          },
                                        )
                                      }
                                    >
                                      Add conditional route
                                    </button>
                                  )}
                                </div>
                                <details>
                                  <summary className="cursor-pointer text-sm">
                                    Raw action details
                                  </summary>
                                  <pre className="overflow-auto text-xs">
                                    {JSON.stringify(action, null, 2)}
                                  </pre>
                                </details>
                                <button
                                  type="button"
                                  className={buttonClass}
                                  onClick={() =>
                                    setPendingTransition({
                                      stageIndex,
                                      actionIndex,
                                      label: String(
                                        action.label ||
                                          action.actionId ||
                                          'this transition',
                                      ),
                                      source: String(
                                        stage.label ||
                                          stage.stageId ||
                                          `Stage ${stageIndex + 1}`,
                                      ),
                                      target: String(
                                        action.toStage || 'unspecified target',
                                      ),
                                    })
                                  }
                                >
                                  Remove transition
                                </button>
                              </div>
                            ) : (
                              <details key={actionIndex}>
                                <summary className="cursor-pointer text-sm">
                                  Read-only action
                                </summary>
                                <pre className="overflow-auto text-xs">
                                  {JSON.stringify(action, null, 2)}
                                </pre>
                              </details>
                            ),
                          )}
                        {(stage.action === undefined ||
                          isObjectArray(stage.action)) && (
                          <button
                            type="button"
                            className={buttonClass}
                            onClick={() =>
                              updateStage(stageIndex, (item) => {
                                item.action = [
                                  ...(isObjectArray(item.action)
                                    ? item.action
                                    : []),
                                  {
                                    actionId: '',
                                    actionType: 'transition',
                                    label: '',
                                    toStage: '',
                                  },
                                ];
                              })
                            }
                          >
                            Add transition
                          </button>
                        )}
                      </fieldset>
                    ) : null,
                  )
                ) : (
                  <p className="text-sm">
                    Stages have an unsupported structure and are shown in the
                    raw definition.
                  </p>
                )}
                {editable && (
                  <div className="flex gap-2">
                    {isObjectArray(workflow.stage) &&
                      workflow.stage.length === 0 && (
                        <button
                          type="button"
                          className={buttonClass}
                          disabled={busy}
                          onClick={addStage}
                        >
                          Add stage
                        </button>
                      )}
                    <button
                      type="submit"
                      disabled={busy || !isObjectArray(workflow.stage)}
                      className="rounded bg-cyan-800 px-3 py-2 text-sm text-white disabled:opacity-50"
                    >
                      Save to change set
                    </button>
                  </div>
                )}
                <details>
                  <summary className="cursor-pointer text-sm">
                    Raw workflow definition
                  </summary>
                  <pre className="overflow-auto text-xs">
                    {JSON.stringify(workflow, null, 2)}
                  </pre>
                </details>
              </form>
            )}
          </div>
        </>
      )}
      {pendingTransition && (
        <ConfirmationDialog
          title="Remove transition?"
          message={`Remove "${pendingTransition.label}" from ${pendingTransition.source} to ${pendingTransition.target}, including all its stored details? This change is not saved until you save the workflow.`}
          confirmLabel="Remove transition"
          tone="danger"
          onCancel={() => setPendingTransition(null)}
          onConfirm={() => {
            updateStage(pendingTransition.stageIndex, (item) => {
              if (isObjectArray(item.action))
                item.action.splice(pendingTransition.actionIndex, 1);
            });
            setNotice(
              `Removed "${pendingTransition.label}" from ${pendingTransition.source} to ${pendingTransition.target}. Save to change set to keep this change.`,
            );
            setPendingTransition(null);
          }}
        />
      )}
      {pendingStage !== null &&
        workflow &&
        isObjectArray(workflow.stage) &&
        workflow.stage[pendingStage] && (
          <ConfirmationDialog
            title="Remove stage?"
            message={`Remove stage ${String(workflow.stage[pendingStage].label || workflow.stage[pendingStage].stageId || '')} and all its stored details? Transitions targeting it must be updated.`}
            confirmLabel="Remove stage"
            tone="danger"
            onCancel={() => setPendingStage(null)}
            onConfirm={() => {
              removeStage(pendingStage);
              setPendingStage(null);
            }}
          />
        )}
      {confirmExit && (
        <ConfirmationDialog
          title="Discard unsaved changes?"
          message="Your workflow changes have not been saved to the onboarding set."
          confirmLabel="Discard changes"
          tone="danger"
          onCancel={() => setConfirmExit(false)}
          onConfirm={() => {
            setConfirmExit(false);
            onBack();
          }}
        />
      )}
    </section>
  );
}
