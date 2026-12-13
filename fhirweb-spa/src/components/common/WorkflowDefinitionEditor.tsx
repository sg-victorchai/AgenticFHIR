import { useEffect, useRef, useState } from 'react';
import {
  readWorkflowDefinition,
  saveWorkflowDefinition,
  type WorkflowObject,
} from '../../services/workflowEditorService';
import WorkflowOverview from './WorkflowOverview';
import ConfirmationDialog from './ConfirmationDialog';
import WorkflowStageFields from '../service-builder/WorkflowStageFields';
import WorkflowConditionalRoutes from '../service-builder/WorkflowConditionalRoutes';
import WorkflowWrites from '../service-builder/WorkflowWrites';
import WorkflowActionFields from '../service-builder/WorkflowActionFields';
import WorkflowApprovalFields from '../service-builder/WorkflowApprovalFields';
import {
  isObject,
  isObjectArray,
  isString,
  retained,
  validation,
  withoutServerVersion,
} from '../service-builder/workflowModel';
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
                        <WorkflowStageFields
                          stage={stage}
                          onLabel={(value) =>
                            updateStage(stageIndex, (item) => {
                              item.label = value;
                            })
                          }
                          onExpression={(value) =>
                            updateStage(stageIndex, (item) => {
                              item.stageExpression = value;
                            })
                          }
                          onTerminal={(value) =>
                            updateStage(stageIndex, (item) => {
                              item.uiHint = {
                                ...(isObject(item.uiHint) ? item.uiHint : {}),
                                terminal: value,
                              };
                            })
                          }
                        />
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
                            return (
                              <WorkflowApprovalFields
                                approval={approval}
                                stages={
                                  isObjectArray(workflow.stage)
                                    ? workflow.stage
                                    : []
                                }
                                actions={stage.action}
                                groups={approvalGroups}
                                groupsError={approvalGroupsError}
                                assigneeMode={assigneeMode}
                                onAssigneeMode={(mode) => setAssigneeMode(mode)}
                                onEdit={({ field, value }) =>
                                  updateStage(stageIndex, (item) => {
                                    item.approvalConfig = {
                                      ...(isObject(item.approvalConfig)
                                        ? item.approvalConfig
                                        : {}),
                                      [field]: value,
                                    };
                                  })
                                }
                              />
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
                                <WorkflowActionFields
                                  action={action}
                                  onEdit={(intent) =>
                                    updateAction(
                                      stageIndex,
                                      actionIndex,
                                      (item) => {
                                        if (intent.kind === 'field')
                                          item[intent.field] = intent.value;
                                        else if (
                                          intent.kind === 'role' &&
                                          Array.isArray(item.requiredRole)
                                        )
                                          item.requiredRole[intent.index] =
                                            intent.value;
                                        else if (
                                          intent.kind === 'remove-role' &&
                                          Array.isArray(item.requiredRole)
                                        )
                                          item.requiredRole.splice(
                                            intent.index,
                                            1,
                                          );
                                        else if (intent.kind === 'add-role')
                                          item.requiredRole = [
                                            ...(Array.isArray(item.requiredRole)
                                              ? item.requiredRole
                                              : []),
                                            '',
                                          ];
                                        else if (
                                          intent.kind === 'mutation' &&
                                          isObjectArray(item.fhirMutation)
                                        )
                                          item.fhirMutation[
                                            intent.index
                                          ].expression = intent.expression;
                                        else if (
                                          intent.kind === 'add-mutation'
                                        ) {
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
                                        }
                                      },
                                    )
                                  }
                                />
                                <WorkflowWrites
                                  value={action.relatedWrites}
                                  onEdit={(intent) =>
                                    updateAction(
                                      stageIndex,
                                      actionIndex,
                                      (item) => {
                                        if (
                                          intent.kind === 'change' &&
                                          isObjectArray(item.relatedWrites)
                                        )
                                          item.relatedWrites[intent.index] =
                                            intent.value;
                                        else if (
                                          intent.kind === 'remove' &&
                                          isObjectArray(item.relatedWrites)
                                        )
                                          item.relatedWrites.splice(
                                            intent.index,
                                            1,
                                          );
                                        else if (intent.kind === 'add')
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
                                />
                                <WorkflowConditionalRoutes
                                  value={action.conditionalToStage}
                                  stages={
                                    isObjectArray(workflow.stage)
                                      ? workflow.stage
                                      : []
                                  }
                                  onEdit={(intent) =>
                                    updateAction(
                                      stageIndex,
                                      actionIndex,
                                      (item) => {
                                        if (intent.kind === 'add-route') {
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
                                          return;
                                        }
                                        if (intent.kind === 'remove-route') {
                                          if (
                                            Array.isArray(
                                              item.conditionalToStage,
                                            )
                                          )
                                            item.conditionalToStage.splice(
                                              intent.route,
                                              1,
                                            );
                                          return;
                                        }
                                        if (
                                          !isObjectArray(
                                            item.conditionalToStage,
                                          )
                                        )
                                          return;
                                        const route =
                                          item.conditionalToStage[intent.route];
                                        if (intent.kind === 'field')
                                          route[intent.field] = intent.value;
                                        else if (
                                          intent.kind === 'mutation' &&
                                          isObjectArray(route.fhirMutation)
                                        )
                                          route.fhirMutation[
                                            intent.index
                                          ].expression = intent.expression;
                                        else if (
                                          intent.kind === 'remove-mutation' &&
                                          isObjectArray(route.fhirMutation)
                                        )
                                          route.fhirMutation.splice(
                                            intent.index,
                                            1,
                                          );
                                        else if (
                                          intent.kind === 'add-mutation'
                                        ) {
                                          const mutations = isObjectArray(
                                            route.fhirMutation,
                                          )
                                            ? route.fhirMutation
                                            : [];
                                          const numbers = mutations.map(
                                            (mutation) =>
                                              typeof mutation.sequenceNumber ===
                                              'number'
                                                ? mutation.sequenceNumber
                                                : 0,
                                          );
                                          route.fhirMutation = [
                                            ...mutations,
                                            {
                                              sequenceNumber:
                                                Math.max(0, ...numbers) + 1,
                                              mutationType: 'fhirpath',
                                              expression: '',
                                            },
                                          ];
                                        } else if (intent.kind === 'write') {
                                          const write = intent.intent;
                                          if (
                                            write.kind === 'change' &&
                                            isObjectArray(route.relatedWrites)
                                          )
                                            route.relatedWrites[write.index] =
                                              write.value;
                                          else if (
                                            write.kind === 'remove' &&
                                            isObjectArray(route.relatedWrites)
                                          )
                                            route.relatedWrites.splice(
                                              write.index,
                                              1,
                                            );
                                          else if (write.kind === 'add')
                                            route.relatedWrites = [
                                              ...(isObjectArray(
                                                route.relatedWrites,
                                              )
                                                ? route.relatedWrites
                                                : []),
                                              {
                                                resourceType: '',
                                                operation: 'create',
                                                mapping: [],
                                              },
                                            ];
                                        }
                                      },
                                    )
                                  }
                                />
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
