import type { WorkflowObject } from '../../services/workflowEditorService';
import { isObjectArray, isString } from './workflowModel';

export type WorkflowActionEdit =
  | { kind: 'field'; field: 'actionId' | 'label' | 'toStage'; value: string }
  | { kind: 'role'; index: number; value: string }
  | { kind: 'remove-role'; index: number }
  | { kind: 'add-role' }
  | { kind: 'mutation'; index: number; expression: string }
  | { kind: 'add-mutation' };

export default function WorkflowActionFields({
  action,
  onEdit,
}: {
  action: WorkflowObject;
  onEdit: (intent: WorkflowActionEdit) => void;
}) {
  const inputClass = 'mt-1 block w-full rounded border border-slate-300 p-2';
  const buttonClass =
    'rounded border border-slate-300 px-3 py-1 text-sm disabled:opacity-50';
  const rolesSupported =
    action.requiredRole === undefined ||
    (Array.isArray(action.requiredRole) &&
      action.requiredRole.every((role) => typeof role === 'string'));
  return (
    <>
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
            value={typeof action[field] === 'string' ? action[field] : ''}
            disabled={!isString(action[field])}
            onChange={(event) =>
              onEdit({ kind: 'field', field, value: event.target.value })
            }
          />
        </label>
      ))}
      <div className="space-y-2">
        <h5 className="text-sm font-medium">Required roles</h5>
        {rolesSupported &&
          Array.isArray(action.requiredRole) &&
          action.requiredRole.map((role, index) => (
            <div key={index} className="flex items-end gap-2">
              <label className="block flex-1 text-sm">
                Role {index + 1}
                <input
                  className={inputClass}
                  value={role}
                  onChange={(event) =>
                    onEdit({ kind: 'role', index, value: event.target.value })
                  }
                />
              </label>
              <button
                type="button"
                className={buttonClass}
                onClick={() => onEdit({ kind: 'remove-role', index })}
              >
                Remove role
              </button>
            </div>
          ))}
        {rolesSupported && (
          <button
            type="button"
            className={buttonClass}
            onClick={() => onEdit({ kind: 'add-role' })}
          >
            Add role
          </button>
        )}
      </div>
      <h5 className="text-sm font-medium">FHIRPath mutations</h5>
      {isObjectArray(action.fhirMutation) &&
        action.fhirMutation.map((mutation, index) =>
          mutation.mutationType === 'fhirpath' &&
          isString(mutation.expression) ? (
            <label key={index} className="block text-sm">
              Mutation {index + 1}
              <textarea
                className={inputClass}
                value={
                  typeof mutation.expression === 'string'
                    ? mutation.expression
                    : ''
                }
                onChange={(event) =>
                  onEdit({
                    kind: 'mutation',
                    index,
                    expression: event.target.value,
                  })
                }
              />
            </label>
          ) : (
            <pre key={index} className="overflow-auto text-xs">
              {JSON.stringify(mutation, null, 2)}
            </pre>
          ),
        )}
      {(action.fhirMutation === undefined ||
        isObjectArray(action.fhirMutation)) && (
        <button
          type="button"
          className={buttonClass}
          onClick={() => onEdit({ kind: 'add-mutation' })}
        >
          Add mutation
        </button>
      )}
    </>
  );
}
