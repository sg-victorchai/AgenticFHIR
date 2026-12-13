import type { WorkflowObject } from '../../services/workflowEditorService';

const inputClass = 'mt-1 block w-full rounded border border-slate-300 p-2';
export default function WorkflowRouteFields({
  route,
  stages,
  onCondition,
  onTarget,
}: {
  route: WorkflowObject;
  stages: WorkflowObject[];
  onCondition: (value: string) => void;
  onTarget: (value: string) => void;
}) {
  return (
    <>
      <label className="block text-sm">
        Condition query
        <input
          required
          className={inputClass}
          value={
            typeof route.conditionQuery === 'string' ? route.conditionQuery : ''
          }
          onChange={(event) => onCondition(event.target.value)}
        />
      </label>
      <label className="block text-sm">
        Go to stage
        <select
          required
          className={inputClass}
          value={typeof route.toStage === 'string' ? route.toStage : ''}
          onChange={(event) => onTarget(event.target.value)}
        >
          <option value="">Select stage</option>
          {stages.map((candidate, candidateIndex) => (
            <option
              key={candidateIndex}
              value={String(candidate.stageId || '')}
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
    </>
  );
}
