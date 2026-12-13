import type { WorkflowObject } from '../../services/workflowEditorService';
import WorkflowRouteFields from './WorkflowRouteFields';
import WorkflowWrites, { type WorkflowWriteIntent } from './WorkflowWrites';
import { isObjectArray } from './workflowModel';

export type WorkflowRouteIntent =
  | {
      kind: 'field';
      route: number;
      field: 'conditionQuery' | 'toStage';
      value: string;
    }
  | { kind: 'mutation'; route: number; index: number; expression: string }
  | { kind: 'remove-mutation'; route: number; index: number }
  | { kind: 'add-mutation'; route: number }
  | { kind: 'write'; route: number; intent: WorkflowWriteIntent }
  | { kind: 'remove-route'; route: number }
  | { kind: 'add-route' };

export default function WorkflowConditionalRoutes({
  value,
  stages,
  onEdit,
}: {
  value: unknown;
  stages: WorkflowObject[];
  onEdit: (intent: WorkflowRouteIntent) => void;
}) {
  const inputClass = 'mt-1 block w-full rounded border border-slate-300 p-2';
  const buttonClass =
    'rounded border border-slate-300 px-3 py-1 text-sm disabled:opacity-50';
  return (
    <div className="space-y-3 border-t border-slate-200 pt-3">
      <h5 className="text-sm font-medium">Conditional routes</h5>
      {isObjectArray(value) &&
        value.map((route, routeIndex) => (
          <fieldset
            key={routeIndex}
            className="space-y-3 border-l-2 border-amber-300 pl-3"
          >
            <legend className="text-sm font-medium">
              If route {routeIndex + 1}
            </legend>
            <WorkflowRouteFields
              route={route}
              stages={stages}
              onCondition={(next) =>
                onEdit({
                  kind: 'field',
                  route: routeIndex,
                  field: 'conditionQuery',
                  value: next,
                })
              }
              onTarget={(next) =>
                onEdit({
                  kind: 'field',
                  route: routeIndex,
                  field: 'toStage',
                  value: next,
                })
              }
            />
            <div className="space-y-2">
              <h6 className="text-sm font-medium">
                What changes on this branch
              </h6>
              {isObjectArray(route.fhirMutation) &&
                route.fhirMutation.map((mutation, index) => (
                  <div key={index} className="space-y-1">
                    {mutation.mutationType === 'fhirpath' &&
                    typeof mutation.expression === 'string' ? (
                      <label className="block text-sm">
                        Branch mutation {index + 1}
                        <textarea
                          className={inputClass}
                          value={mutation.expression}
                          onChange={(event) =>
                            onEdit({
                              kind: 'mutation',
                              route: routeIndex,
                              index,
                              expression: event.target.value,
                            })
                          }
                        />
                      </label>
                    ) : (
                      <pre className="overflow-auto text-xs">
                        {JSON.stringify(mutation, null, 2)}
                      </pre>
                    )}
                    <button
                      type="button"
                      className="text-xs text-rose-800 underline"
                      onClick={() =>
                        onEdit({
                          kind: 'remove-mutation',
                          route: routeIndex,
                          index,
                        })
                      }
                    >
                      Remove branch mutation
                    </button>
                  </div>
                ))}
              {(route.fhirMutation === undefined ||
                isObjectArray(route.fhirMutation)) && (
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() =>
                    onEdit({ kind: 'add-mutation', route: routeIndex })
                  }
                >
                  Add branch mutation
                </button>
              )}
            </div>
            <WorkflowWrites
              value={route.relatedWrites}
              branch
              onEdit={(intent) =>
                onEdit({ kind: 'write', route: routeIndex, intent })
              }
            />
            <button
              type="button"
              className="text-sm text-rose-800 underline"
              onClick={() =>
                onEdit({ kind: 'remove-route', route: routeIndex })
              }
            >
              Remove conditional route
            </button>
          </fieldset>
        ))}
      {(value === undefined || isObjectArray(value)) && (
        <button
          type="button"
          className={buttonClass}
          onClick={() => onEdit({ kind: 'add-route' })}
        >
          Add conditional route
        </button>
      )}
    </div>
  );
}
