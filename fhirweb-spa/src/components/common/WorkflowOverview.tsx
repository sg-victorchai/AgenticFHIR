import type { WorkflowObject } from '../../services/workflowEditorService';

const object = (value: unknown): value is WorkflowObject =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): string =>
  typeof value === 'string' ? value : '';
const entries = (value: unknown): WorkflowObject[] =>
  Array.isArray(value) ? value.filter(object) : [];

export default function WorkflowOverview({
  workflow,
  selectedStage,
  onSelectStage,
}: {
  workflow: WorkflowObject;
  selectedStage: number;
  onSelectStage?: (index: number) => void;
}) {
  const stages = entries(workflow.stage);
  const transitions = stages.reduce(
    (count, stage) =>
      count +
      entries(stage.action).filter(
        (action) => action.actionType === 'transition',
      ).length,
    0,
  );
  return (
    <section aria-label="Workflow overview" className="min-w-0 space-y-4">
      <div>
        <h3 className="font-semibold">
          {text(workflow.title) || text(workflow.name) || 'Workflow definition'}
        </h3>
        <p className="text-sm text-slate-600">
          {stages.length} stages · {transitions} transitions
          {workflow.status ? ` · ${text(workflow.status)}` : ''}
        </p>
      </div>
      {text(workflow.targetResourceProfile) && (
        <p className="break-all font-mono text-xs text-slate-600">
          {text(workflow.targetResourceProfile)}
        </p>
      )}
      <details className="text-sm">
        <summary className="cursor-pointer text-cyan-800">
          Definition metadata
        </summary>
        <pre className="mt-2 overflow-auto whitespace-pre-wrap break-words text-xs">
          {JSON.stringify(
            {
              id: workflow.id,
              identifier: workflow.identifier,
              meta: workflow.meta,
            },
            null,
            2,
          )}
        </pre>
      </details>
      {stages.length ? (
        <ol className="space-y-4">
          {stages.map((stage, index) => (
            <li
              key={index}
              className={`border-l-2 pl-3 ${onSelectStage && selectedStage === index ? 'border-cyan-700' : 'border-cyan-200'}`}
            >
              {onSelectStage ? (
                <button
                  type="button"
                  aria-pressed={selectedStage === index}
                  aria-label={`Edit stage: ${text(stage.label) || text(stage.stageId) || `Stage ${index + 1}`}`}
                  onClick={() => onSelectStage(index)}
                  className={`flex w-full items-center justify-between gap-3 rounded border px-3 py-2 text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-700 ${stage.stageType === 'approval' ? 'border-amber-400 bg-amber-50 text-amber-950' : selectedStage === index ? 'border-cyan-700 bg-cyan-50 text-cyan-950' : 'border-slate-300 bg-white text-slate-900 hover:border-cyan-700 hover:bg-cyan-50'}`}
                >
                  <span className="min-w-0 break-words font-semibold">
                    {stage.stageType === 'approval' ? '⏳ ' : ''}
                    {text(stage.label) ||
                      text(stage.stageId) ||
                      `Stage ${index + 1}`}
                  </span>
                  <span
                    aria-hidden="true"
                    className="shrink-0 text-xs font-medium text-cyan-800"
                  >
                    {selectedStage === index ? 'Editing' : 'Edit stage'}
                  </span>
                </button>
              ) : (
                <h4 className="font-semibold">
                  {stage.stageType === 'approval' ? '⏳ ' : ''}
                  {text(stage.label) ||
                    text(stage.stageId) ||
                    `Stage ${index + 1}`}
                </h4>
              )}
              {stage.stageType === 'approval' && (
                <p className="mt-1 text-xs font-medium text-amber-800">
                  Approval gate · awaits approval decision
                </p>
              )}
              <p className="break-words font-mono text-xs text-slate-500">
                {text(stage.stageId)}
              </p>
              {object(stage.uiHint) && stage.uiHint.terminal === true && (
                <p className="text-xs font-medium text-emerald-800">
                  Final stage
                </p>
              )}
              {text(stage.actor) && (
                <p className="text-xs text-slate-600">
                  Actor: {text(stage.actor)}
                </p>
              )}
              {text(stage.description) && (
                <p className="mt-1 text-sm text-slate-600">
                  {text(stage.description)}
                </p>
              )}
              {text(stage.stageExpression) && (
                <p className="mt-1 break-words font-mono text-xs text-slate-600">
                  Stage condition: {text(stage.stageExpression)}
                </p>
              )}
              {entries(stage.action).map((action, actionIndex) => (
                <div
                  key={actionIndex}
                  className="mt-2 border-l border-slate-200 pl-3 text-sm"
                >
                  <p className="break-words font-medium">
                    {text(action.actionType) === 'transition' &&
                    text(action.toStage)
                      ? `${text(stage.stageId)} → ${text(action.toStage)} · `
                      : ''}
                    {text(action.label) || text(action.actionId) || 'Action'}
                  </p>
                  {Array.isArray(action.requiredRole) &&
                    action.requiredRole.length > 0 && (
                      <p className="text-xs text-slate-600">
                        Roles: {action.requiredRole.map(String).join(', ')}
                      </p>
                    )}
                  {action.guard != null && (
                    <p className="break-words text-xs text-slate-600">
                      Guard:{' '}
                      {typeof action.guard === 'string'
                        ? action.guard
                        : JSON.stringify(action.guard)}
                    </p>
                  )}
                  {(
                    [
                      'prerequisite',
                      'conditionalToStage',
                      'fhirMutation',
                    ] as const
                  ).map(
                    (field) =>
                      Array.isArray(action[field]) &&
                      action[field].length > 0 && (
                        <details
                          key={field}
                          className="mt-1 text-xs text-slate-600"
                        >
                          <summary className="cursor-pointer">
                            {
                              {
                                prerequisite: 'Prerequisites',
                                conditionalToStage: 'Conditional routes',
                                fhirMutation: 'FHIR mutations',
                              }[field]
                            }{' '}
                            ({action[field].length})
                          </summary>
                          <div className="mt-1 space-y-2 border-l-2 border-amber-200 pl-2">
                            {action[field].map(
                              (item: unknown, itemIndex: number) => (
                                <div key={itemIndex} className="break-words">
                                  {object(item) ? (
                                    <>
                                      {text(item.label) && (
                                        <p className="font-medium">
                                          {text(item.label)}
                                        </p>
                                      )}
                                      {text(item.description) && (
                                        <p>{text(item.description)}</p>
                                      )}
                                      {text(item.checkQuery) && (
                                        <p>Query: {text(item.checkQuery)}</p>
                                      )}
                                      {text(item.conditionQuery) && (
                                        <p>
                                          Condition: {text(item.conditionQuery)}
                                        </p>
                                      )}
                                      {text(item.toStage) && (
                                        <p>Target: {text(item.toStage)}</p>
                                      )}
                                      {text(item.mutationType) && (
                                        <p>Type: {text(item.mutationType)}</p>
                                      )}
                                      {text(item.expression) && (
                                        <p className="font-mono">
                                          {text(item.expression)}
                                        </p>
                                      )}
                                      <details>
                                        <summary className="cursor-pointer">
                                          Details
                                        </summary>
                                        <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words">
                                          {JSON.stringify(item, null, 2)}
                                        </pre>
                                      </details>
                                    </>
                                  ) : (
                                    <pre className="whitespace-pre-wrap break-words">
                                      {JSON.stringify(item, null, 2)}
                                    </pre>
                                  )}
                                </div>
                              ),
                            )}
                          </div>
                        </details>
                      ),
                  )}
                </div>
              ))}
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-slate-600">No stages available.</p>
      )}
    </section>
  );
}
