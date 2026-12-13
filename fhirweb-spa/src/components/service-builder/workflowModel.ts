import type { WorkflowObject } from '../../services/workflowEditorService';
import { fhirWriteProblems } from '../common/FhirWriteEditor';

export const isObject = (value: unknown): value is WorkflowObject =>
  !!value && typeof value === 'object' && !Array.isArray(value);
export const isString = (value: unknown) =>
  value === undefined || typeof value === 'string';
export const isObjectArray = (value: unknown): value is WorkflowObject[] =>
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
export const retained = (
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

export const withoutServerVersion = (
  workflow: WorkflowObject,
): WorkflowObject => {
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

export function validation(workflow: WorkflowObject): string[] {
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
