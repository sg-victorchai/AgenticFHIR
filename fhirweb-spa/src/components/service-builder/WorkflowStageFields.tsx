import type { WorkflowObject } from '../../services/workflowEditorService';
import { isObject, isString } from './workflowModel';

const inputClass = 'mt-1 block w-full rounded border border-slate-300 p-2';
export default function WorkflowStageFields({
  stage,
  onLabel,
  onExpression,
  onTerminal,
}: {
  stage: WorkflowObject;
  onLabel: (value: string) => void;
  onExpression: (value: string) => void;
  onTerminal: (value: boolean) => void;
}) {
  return (
    <>
      <label className="block text-sm">
        Stage ID
        <input
          className={inputClass}
          value={typeof stage.stageId === 'string' ? stage.stageId : ''}
          readOnly
        />
      </label>
      <label className="block text-sm">
        Stage label
        <input
          className={inputClass}
          value={typeof stage.label === 'string' ? stage.label : ''}
          disabled={!isString(stage.label)}
          onChange={(event) => onLabel(event.target.value)}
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
          onChange={(event) => onExpression(event.target.value)}
        />
      </label>
      <label className="block text-sm">
        <input
          type="checkbox"
          checked={isObject(stage.uiHint) && stage.uiHint.terminal === true}
          disabled={
            (stage.uiHint !== undefined && !isObject(stage.uiHint)) ||
            (isObject(stage.uiHint) &&
              stage.uiHint.terminal !== undefined &&
              typeof stage.uiHint.terminal !== 'boolean')
          }
          onChange={(event) => onTerminal(event.target.checked)}
        />{' '}
        Final stage
      </label>
    </>
  );
}
