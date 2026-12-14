import type { WorkflowObject } from '../../services/workflowEditorService';
import type { OperationGroupSummary } from '../../services/configuredAssetsService';
import { isObject, isObjectArray } from './workflowModel';

export type ApprovalEdit =
  | { field: 'assignedTo'; value: { source: string } | { value: string } }
  | { field: 'group' | 'deadlineDuration'; value: string | undefined }
  | {
      field:
        | 'toStage'
        | 'rejectStage'
        | 'onDeadline'
        | 'onDeadlineActionId'
        | 'escalateTo';
      value: string;
    }
  | { field: 'allowComment'; value: boolean };

export default function WorkflowApprovalFields({
  approval,
  stages,
  actions,
  groups,
  groupsError,
  assigneeMode,
  onAssigneeMode,
  onEdit,
}: {
  approval: WorkflowObject;
  stages: WorkflowObject[];
  actions: unknown;
  groups: OperationGroupSummary[];
  groupsError: string;
  assigneeMode: 'user' | 'fhirpath';
  onAssigneeMode: (mode: 'user' | 'fhirpath') => void;
  onEdit: (intent: ApprovalEdit) => void;
}) {
  const inputClass = 'mt-1 block w-full rounded border border-slate-300 p-2';
  const text = (field: string) =>
    typeof approval[field] === 'string' ? (approval[field] as string) : '';
  const groupOptions = (value: string) => (
    <>
      <option value="">
        {value === text('group') ? 'No group' : 'Select operation group'}
      </option>
      {value && !groups.some((group) => group.groupCode === value) && (
        <option value={value}>{value} (current)</option>
      )}
      {groups.map((group) => (
        <option key={group.groupCode} value={group.groupCode}>
          {group.displayName || group.groupCode}
        </option>
      ))}
    </>
  );
  return (
    <section
      aria-label="Approval gate configuration"
      className="space-y-3 border-l-4 border-amber-500 bg-amber-50 p-3"
    >
      <h3 className="font-semibold">Approval gate</h3>
      <p className="text-xs text-amber-950">
        Transitions remain blocked until an authorized reviewer acts. Runtime
        authorization must be enforced by the server.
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
                typeof approval.assignedTo.source === 'string'
                  ? 'fhirpath'
                  : assigneeMode
              }
              onChange={(event) =>
                onAssigneeMode(event.target.value as 'user' | 'fhirpath')
              }
            >
              <option value="user">User ID</option>
              <option value="fhirpath">FHIRPath</option>
            </select>
            <input
              aria-label="Assigned user or FHIRPath"
              className={inputClass}
              value={
                isObject(approval.assignedTo)
                  ? String(
                      approval.assignedTo[
                        assigneeMode === 'fhirpath' ? 'source' : 'value'
                      ] || '',
                    )
                  : text('assignedTo')
              }
              placeholder={
                assigneeMode === 'user'
                  ? 'practitioner-abc'
                  : 'resource.requester.reference'
              }
              onChange={(event) =>
                onEdit({
                  field: 'assignedTo',
                  value:
                    assigneeMode === 'fhirpath'
                      ? { source: event.target.value }
                      : { value: event.target.value },
                })
              }
            />
          </div>
          {assigneeMode === 'fhirpath' && (
            <span className="mt-1 block text-xs text-slate-600">
              This editor stores the expression as a string for the current
              backend contract. The spec also documents an object form; confirm
              backend support before changing the serialized shape.
            </span>
          )}
        </label>
        <label className="text-sm">
          Approval group
          <select
            className={inputClass}
            value={text('group')}
            onChange={(event) =>
              onEdit({ field: 'group', value: event.target.value || undefined })
            }
          >
            {groupOptions(text('group'))}
          </select>
          {groupsError && (
            <span role="status" className="mt-1 block text-xs text-amber-900">
              Could not load operation groups: {groupsError}. Current group
              codes are preserved.
            </span>
          )}
          {!groups.length && !groupsError && (
            <span className="mt-1 block text-xs text-slate-600">
              No operation groups found for this tenant.
            </span>
          )}
        </label>
        {(
          [
            ['toStage', 'Approve to stage'],
            ['rejectStage', 'Reject to stage'],
          ] as const
        ).map(([field, label]) => (
          <label key={field} className="text-sm">
            {label}
            <select
              required
              className={inputClass}
              value={text(field)}
              onChange={(event) => onEdit({ field, value: event.target.value })}
            >
              <option value="">Select stage</option>
              {stages.map((stage, index) => (
                <option key={index} value={String(stage.stageId || '')}>
                  {String(stage.label || stage.stageId || `Stage ${index + 1}`)}
                </option>
              ))}
            </select>
          </label>
        ))}
        <label className="text-sm">
          Deadline duration
          <input
            className={inputClass}
            value={text('deadlineDuration')}
            placeholder="P7D or PT4H"
            onChange={(event) =>
              onEdit({
                field: 'deadlineDuration',
                value: event.target.value || undefined,
              })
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
              onEdit({ field: 'onDeadline', value: event.target.value })
            }
          >
            <option value="notify-only">Notify only</option>
            <option value="escalate">Escalate</option>
            <option value="auto-reject">Auto-reject</option>
          </select>
        </label>
        {text('onDeadline').toLowerCase() === 'auto-reject' && (
          <label className="text-sm">
            Action to fire on deadline
            <select
              required
              className={inputClass}
              value={text('onDeadlineActionId')}
              onChange={(event) =>
                onEdit({
                  field: 'onDeadlineActionId',
                  value: event.target.value,
                })
              }
            >
              <option value="">Select action</option>
              {(isObjectArray(actions) ? actions : []).map(
                (action) =>
                  typeof action.actionId === 'string' && (
                    <option key={action.actionId} value={action.actionId}>
                      {String(action.label || action.actionId)}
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
              onEdit({ field: 'allowComment', value: event.target.checked })
            }
          />
          Allow approver comments
        </label>
        {text('onDeadline').toLowerCase() === 'escalate' && (
          <label className="text-sm sm:col-span-2">
            Escalate to operation group
            <select
              required
              className={inputClass}
              value={text('escalateTo')}
              onChange={(event) =>
                onEdit({ field: 'escalateTo', value: event.target.value })
              }
            >
              <option value="">Select operation group</option>
              {text('escalateTo') &&
                !groups.some(
                  (group) => group.groupCode === approval.escalateTo,
                ) && (
                  <option value={text('escalateTo')}>
                    {text('escalateTo')} (current)
                  </option>
                )}
              {groups.map((group) => (
                <option key={group.groupCode} value={group.groupCode}>
                  {group.displayName || group.groupCode}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <p className="text-xs text-slate-600">
        A group selection does not itself enforce membership. Confirm
        server-side approval authorization before enabling this gate in
        production.
      </p>
    </section>
  );
}
