import type { WorkflowObject } from '../../services/workflowEditorService';
import FhirWriteEditor from '../common/FhirWriteEditor';
import { isObjectArray } from './workflowModel';

export type WorkflowWriteIntent =
  | { kind: 'change'; index: number; value: WorkflowObject }
  | { kind: 'remove'; index: number }
  | { kind: 'add' };

export default function WorkflowWrites({
  value,
  branch = false,
  onEdit,
}: {
  value: unknown;
  branch?: boolean;
  onEdit: (intent: WorkflowWriteIntent) => void;
}) {
  const buttonClass =
    'rounded border border-slate-300 px-3 py-1 text-sm disabled:opacity-50';
  return (
    <div
      className={
        branch ? 'space-y-2' : 'space-y-2 border-t border-slate-200 pt-3'
      }
    >
      <h5 className="text-sm font-medium">
        {branch ? 'Also writes for this branch' : 'Also writes'}
      </h5>
      {isObjectArray(value) &&
        value.map((write, index) => (
          <div key={index} className="space-y-2">
            <FhirWriteEditor
              value={write}
              onChange={(next) =>
                onEdit({ kind: 'change', index, value: next })
              }
            />
            <button
              type="button"
              className={buttonClass}
              onClick={() => onEdit({ kind: 'remove', index })}
            >
              {branch ? 'Remove branch write' : 'Remove write'}
            </button>
          </div>
        ))}
      {(value === undefined || isObjectArray(value)) && (
        <button
          type="button"
          className={buttonClass}
          onClick={() => onEdit({ kind: 'add' })}
        >
          {branch ? 'Add branch write' : 'Add write'}
        </button>
      )}
    </div>
  );
}
