import type React from 'react';
import type { PersonaSummary, PersonaDetail } from '../../services/agentBuilderService';
import EvaluationCohortEditor from './EvaluationCohortEditor';
import ScenarioScoringEditor from './ScenarioScoringEditor';
import { Button, Icon } from './ui';
import type { ScenarioDraft } from './useScenarioDraft';

export interface ScenarioEditorProps {
  evaluationTarget: PersonaSummary; evaluationDetail: PersonaDetail | null; evaluationDetailError: string | null;
  draft: ScenarioDraft; busy: boolean;
  onChange: (patch: Partial<ScenarioDraft>) => void;
  onSettingsChange: (change: (previous: ScenarioDraft['testSettings']) => ScenarioDraft['testSettings']) => void;
  onChanged: () => void; onCancel: () => void; onSubmit: (event: React.FormEvent) => Promise<void>;
}
export function ScenarioEditor({ evaluationTarget, evaluationDetail, evaluationDetailError, draft, busy, onChange, onSettingsChange, onChanged, onCancel, onSubmit }: ScenarioEditorProps) {
  const { testSettings, scenarioName, scenarioQuestion, scenarioScoring, hitlComparisonEnabled, hitlRefineInstruction, hitlApplyToCount, hitlGoldSets, scenarioParams, seedDescription, seedGroups } = draft;
  return (                  <form
                    onSubmit={onSubmit}
                    onChangeCapture={() => onChanged()}
                    onClickCapture={(event) => {
                      const button = (event.target as HTMLElement).closest(
                        'button',
                      );
                      if (
                        button &&
                        button.type !== 'submit' &&
                        button.textContent?.trim() !== 'Cancel' &&
                        button.getAttribute('aria-label') !==
                          'Close scenario draft'
                      )
                        onChanged();
                    }}
                    className="grid gap-4 rounded-2xl border-2 border-slate-300 bg-white p-5 shadow-md shadow-slate-900/[0.04] xl:grid-cols-2"
                  >
                    <div className="xl:col-span-2 flex items-start justify-between">
                      <div>
                        <h2 className="text-sm font-semibold">
                          New scenario · {evaluationTarget.name}
                        </h2>
                        <p className="mt-1 text-xs text-slate-500">
                          {evaluationTarget.personaType} ·{' '}
                          {evaluationTarget.version}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onCancel()
                        }
                        aria-label="Close scenario draft"
                        className="text-slate-400 hover:text-slate-700"
                      >
                        <Icon name="close" />
                      </button>
                    </div>
                    <label className="text-xs font-medium text-slate-600">
                      Evaluation name
                      <input
                        required
                        value={scenarioName}
                        placeholder="e.g. Diabetes care gaps - patients missing HbA1c"
                        onChange={(e) => onChange({ scenarioName: e.target.value })}
                        className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                      />
                    </label>
                    <label className="text-xs font-medium text-slate-600">
                      Test patient population
                      <textarea
                        required
                        rows={3}
                        value={seedDescription}
                        placeholder="e.g. 20 diabetic patients: 10 with recent HbA1c, 10 without"
                        onChange={(e) => onChange({ seedDescription: e.target.value })}
                        className="mt-1.5 w-full resize-y rounded-lg border border-slate-200 px-3 py-2 text-sm"
                      />
                    </label>
                    <EvaluationCohortEditor
                      groups={seedGroups}
                      onChange={(value) => onChange({ seedGroups: value })}
                    />
                    {evaluationDetailError ? (
                      <p
                        role="alert"
                        className="xl:col-span-2 text-sm text-rose-700"
                      >
                        {evaluationDetailError}
                      </p>
                    ) : !evaluationDetail ? (
                      <p className="text-sm text-slate-500">
                        Loading agent test settings...
                      </p>
                    ) : evaluationDetail.params?.length ? (
                      <fieldset className="grid gap-3 sm:grid-cols-2 xl:col-span-2">
                        <legend className="mb-2 text-sm font-semibold text-slate-800">
                          Persona parameter test value
                        </legend>
                        {evaluationDetail.params
                          .filter(
                            (param) =>
                              !param.dependsOn ||
                              testSettings[param.dependsOn.param] ===
                                param.dependsOn.value,
                          )
                          .map((param) => (
                            <label
                              key={param.id}
                              className="min-w-0 text-xs font-medium text-slate-600"
                            >
                              {param.label || param.id}
                              {param.required ? ' *' : ''}
                              {param.type === 'boolean' ? (
                                <input
                                  type="checkbox"
                                  checked={Boolean(testSettings[param.id])}
                                  onChange={(event) =>
                                    onSettingsChange((previous) => ({
                                      ...previous,
                                      [param.id]: event.target.checked,
                                    }))
                                  }
                                  className="ml-2"
                                />
                              ) : param.type === 'location_group' ||
                                param.type === 'location-group' ? (
                                <div className="mt-1 grid gap-2">
                                  {['city', 'state', 'postalCode'].map(
                                    (field) => (
                                      <input
                                        key={field}
                                        aria-label={`${param.label || param.id}: ${field}`}
                                        placeholder={
                                          field === 'postalCode'
                                            ? 'Postal code'
                                            : field.charAt(0).toUpperCase() +
                                              field.slice(1)
                                        }
                                        value={
                                          testSettings[param.id]?.[field] ?? ''
                                        }
                                        onChange={(event) =>
                                          onSettingsChange((previous) => ({
                                            ...previous,
                                            [param.id]: {
                                              ...previous[param.id],
                                              [field]: event.target.value,
                                            },
                                          }))
                                        }
                                        className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                                      />
                                    ),
                                  )}
                                </div>
                              ) : param.options?.length ? (
                                <select
                                  required={param.required}
                                  value={testSettings[param.id] ?? ''}
                                  onChange={(event) =>
                                    onSettingsChange((previous) => ({
                                      ...previous,
                                      [param.id]: event.target.value,
                                    }))
                                  }
                                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                                >
                                  <option value="">Select a value</option>
                                  {param.options.map((option: any) => (
                                    <option
                                      key={String(option.value ?? option)}
                                      value={option.value ?? option}
                                    >
                                      {option.label ?? String(option)}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <input
                                  required={param.required}
                                  type={
                                    ['integer', 'number'].includes(param.type)
                                      ? 'number'
                                      : 'text'
                                  }
                                  min={param.min}
                                  max={param.max}
                                  step={param.type === 'integer' ? 1 : 'any'}
                                  placeholder={
                                    param.default !== undefined
                                      ? `e.g. ${param.default}`
                                      : `Enter ${param.label || param.id}`
                                  }
                                  value={testSettings[param.id] ?? ''}
                                  onChange={(event) =>
                                    onSettingsChange((previous) => ({
                                      ...previous,
                                      [param.id]:
                                        ['integer', 'number'].includes(
                                          param.type,
                                        ) && event.target.value !== ''
                                          ? Number(event.target.value)
                                          : event.target.value,
                                    }))
                                  }
                                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                                />
                              )}
                              {param.description && (
                                <span className="mt-1 block font-normal text-slate-500">
                                  {param.description}
                                </span>
                              )}
                            </label>
                          ))}
                      </fieldset>
                    ) : evaluationTarget.personaType === 'AGENT' ? (
                      <label className="xl:col-span-2 text-xs font-medium text-slate-600">
                        Question to ask the agent
                        <textarea
                          required
                          value={scenarioQuestion}
                          onChange={(e) => onChange({ scenarioQuestion: e.target.value })}
                          rows={5}
                          className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                          placeholder="e.g. Summarise this patient's current conditions and identify any abnormal lab results."
                        />
                        <span className="mt-1 block font-normal text-slate-500">
                          This question is sent to the agent during the
                          evaluation using the sandbox test patients, not real
                          patient records.
                        </span>
                      </label>
                    ) : (
                      <label className="text-xs font-medium text-slate-600">
                        Pipeline test inputs (JSON)
                        <textarea
                          placeholder={
                            'e.g. { "documentType": "text", "documentContent": "Clinical note..." }'
                          }
                          value={scenarioParams}
                          onChange={(e) => onChange({ scenarioParams: e.target.value })}
                          rows={5}
                          className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
                        />
                      </label>
                    )}
                    {evaluationTarget.personaType === 'AGENT' && (
                      <ScenarioScoringEditor
                        value={scenarioScoring}
                        onChange={(value) => onChange({ scenarioScoring: value })}
                        showExpectedWrites={Boolean(
                          evaluationDetail?.tools?.includes('fhir_mutate') ||
                          evaluationDetail?.toolConfig?.fhir_mutate,
                        )}
                      />
                    )}
                    <fieldset className="space-y-3 border-t border-slate-200 pt-4 xl:col-span-2">
                      <legend className="text-sm font-semibold text-slate-900">
                        HITL strategy comparison
                      </legend>
                      <label className="flex items-center gap-2 text-sm text-slate-700">
                        <input
                          type="checkbox"
                          checked={hitlComparisonEnabled}
                          onChange={(event) =>
                            onChange({ hitlComparisonEnabled: event.target.checked })
                          }
                        />
                        Enable APPROVE / REJECT / REFINE evaluation runs
                      </label>
                      {hitlComparisonEnabled && (
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="text-xs font-medium text-slate-600">
                            Number of review steps to simulate
                            <input
                              type="number"
                              min={1}
                              max={100}
                              value={hitlApplyToCount}
                              onChange={(event) =>
                                onChange({ hitlApplyToCount: Number(event.target.value) })
                              }
                              className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                            />
                            <span className="mt-1 block font-normal leading-relaxed text-slate-500">
                              Maximum number of HITL review requests the
                              simulated reviewer will answer in each run. The
                              comparison runs use the same patient data and
                              apply APPROVE, REJECT, or REFINE to each request.
                              Set this to the number of review steps the agent
                              is expected to request.
                            </span>
                          </label>
                          <label className="text-xs font-medium text-slate-600 sm:col-span-2">
                            Instruction sent to the agent for REFINE
                            <textarea
                              required
                              rows={2}
                              value={hitlRefineInstruction}
                              onChange={(event) =>
                                onChange({ hitlRefineInstruction: event.target.value })
                              }
                              placeholder="e.g. Add a follow-up appointment for the patient."
                              className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
                            />
                          </label>
                          <label className="text-xs font-medium text-slate-600 sm:col-span-2">
                            Expected writes by strategy (optional JSON)
                            <textarea
                              rows={4}
                              value={hitlGoldSets}
                              onChange={(event) =>
                                onChange({ hitlGoldSets: event.target.value })
                              }
                              placeholder={
                                '{ "approve": { "entries": [] }, "reject": { "entries": [] }, "refine": { "entries": [] } }'
                              }
                              className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-xs"
                            />
                            <span className="mt-1 block font-normal leading-relaxed text-slate-500">
                              Optional scoring targets for resources expected
                              after each reviewer decision. Leave empty to use
                              the scenario’s standard expected writes for all
                              strategies.
                            </span>
                          </label>
                          <details className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs sm:col-span-2">
                            <summary className="cursor-pointer font-semibold text-cyan-800">
                              Example and field guide
                            </summary>
                            <p className="mt-2 leading-relaxed text-slate-600">
                              Each strategy can have its own expected write
                              bundle. Replace the example entries with the
                              resources that should exist after that decision.
                              Strategies you omit use the scenario’s regular
                              expected writes.
                            </p>
                            <pre className="mt-2 overflow-x-auto rounded bg-slate-950 p-3 text-[11px] leading-relaxed text-slate-100">
                              {`{
  "approve": { "entries": ["<expected resources after approval>"] },
  "reject": { "entries": ["<expected resources after rejection>"] },
  "refine": { "entries": ["<expected resources after refinement>"] }
}`}
                            </pre>
                            <p className="mt-2 leading-relaxed text-slate-600">
                              Use the same expected-write bundle format as the
                              scenario’s base scoring setup. For example, a
                              reject strategy may expect no new resources;
                              approve and refine may expect different CarePlan
                              or MedicationRequest resources.
                            </p>
                          </details>
                          <p className="text-xs text-slate-500 sm:col-span-2">
                            This configuration is saved when the scenario is
                            created. Scenarios cannot be edited; revise one by
                            creating a new scenario.
                          </p>
                        </div>
                      )}
                    </fieldset>
                    <div className="flex items-end justify-end gap-2 xl:col-span-2">
                      <Button
                        type="button"
                        onClick={() =>
                          onCancel()
                        }
                      >
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        tone="dark"
                        disabled={
                          busy ||
                          !evaluationDetail ||
                          Boolean(evaluationDetailError)
                        }
                      >
                        {busy ? 'Creating scenario…' : 'Create & seed sandbox'}
                      </Button>
                    </div>
                  </form>);
}
