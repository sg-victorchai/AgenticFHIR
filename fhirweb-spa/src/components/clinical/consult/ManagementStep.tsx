import React from 'react';
import type { RecordedItem, TabId } from './metadata';
import { ROUTE_SNOMED } from './metadata';
import {
  ErrorBox,
  ExistingRecords,
  RecordedList,
  fieldCls,
  labelCls,
} from './RecordedViews';

interface Props {
  medicationItems: RecordedItem[];
  carePlanItem: RecordedItem | null;
  isAddingMore: Record<TabId, boolean>;
  setIsAddingMore: React.Dispatch<React.SetStateAction<Record<TabId, boolean>>>;
  medForm: {
    drugName: string;
    dose: string;
    unit: string;
    route: string;
    frequency: string;
    instructions: string;
  };
  setMedForm: React.Dispatch<
    React.SetStateAction<{
      drugName: string;
      dose: string;
      unit: string;
      route: string;
      frequency: string;
      instructions: string;
    }>
  >;
  medError: string;
  handleSaveMedication: () => Promise<void>;
  isCreating: boolean;
  carePlanForm: { title: string; description: string };
  setCarePlanForm: React.Dispatch<
    React.SetStateAction<{ title: string; description: string }>
  >;
  carePlanError: string;
  handleSaveCarePlan: () => Promise<void>;
}

export function ManagementStep({
  medicationItems,
  carePlanItem,
  isAddingMore,
  setIsAddingMore,
  medForm,
  setMedForm,
  medError,
  handleSaveMedication,
  isCreating,
  carePlanForm,
  setCarePlanForm,
  carePlanError,
  handleSaveCarePlan,
}: Props) {
  return (
    <div className="space-y-8">
      {(medicationItems.length > 0 || carePlanItem != null) &&
      !isAddingMore.management ? (
        <>
          {medicationItems.length > 0 && (
            <ExistingRecords
              items={medicationItems}
              label="Medications"
              onAddMore={() =>
                setIsAddingMore((m) => ({ ...m, management: true }))
              }
            />
          )}
          {carePlanItem && (
            <div className="border-t border-gray-100 pt-4">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  Care Plan
                </h4>
                {medicationItems.length === 0 && (
                  <button
                    onClick={() =>
                      setIsAddingMore((m) => ({
                        ...m,
                        management: true,
                      }))
                    }
                    className="text-xs font-semibold text-blue-600 border border-blue-300 px-3 py-1 rounded-md hover:bg-blue-50 transition-colors"
                  >
                    + Add More
                  </button>
                )}
              </div>
              <div className="bg-blue-50 border border-blue-200 rounded-md px-3 py-2 text-sm flex items-center justify-between gap-2">
                <span className="font-medium text-gray-700">
                  {carePlanItem.display}
                </span>
                {carePlanItem.note && (
                  <span className="text-gray-500 text-xs flex-shrink-0">
                    {carePlanItem.note}
                  </span>
                )}
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          {/* Medications */}
          <div>
            <h2 className="text-lg font-semibold text-gray-800 mb-1">
              Medications
            </h2>
            <p className="text-sm text-gray-500 mb-4">
              Add medication orders for this encounter.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className={labelCls}>
                  Drug Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Furosemide"
                  className={fieldCls}
                  value={medForm.drugName}
                  onChange={(e) =>
                    setMedForm((f) => ({
                      ...f,
                      drugName: e.target.value,
                    }))
                  }
                />
              </div>
              <div className="flex gap-2">
                <div className="flex-1">
                  <label className={labelCls}>Dose</label>
                  <input
                    type="text"
                    placeholder="e.g. 40"
                    className={fieldCls}
                    value={medForm.dose}
                    onChange={(e) =>
                      setMedForm((f) => ({
                        ...f,
                        dose: e.target.value,
                      }))
                    }
                  />
                </div>
                <div className="w-24">
                  <label className={labelCls}>Unit</label>
                  <select
                    className={fieldCls}
                    value={medForm.unit}
                    onChange={(e) =>
                      setMedForm((f) => ({
                        ...f,
                        unit: e.target.value,
                      }))
                    }
                  >
                    {['mg', 'mcg', 'g', 'mL', 'units', 'IU', '%'].map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className={labelCls}>Route</label>
                <select
                  className={fieldCls}
                  value={medForm.route}
                  onChange={(e) =>
                    setMedForm((f) => ({
                      ...f,
                      route: e.target.value as any,
                    }))
                  }
                >
                  {Object.keys(ROUTE_SNOMED).map((r) => (
                    <option key={r} value={r}>
                      {r.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Frequency</label>
                <select
                  className={fieldCls}
                  value={medForm.frequency}
                  onChange={(e) =>
                    setMedForm((f) => ({
                      ...f,
                      frequency: e.target.value,
                    }))
                  }
                >
                  <option value="">— Select —</option>
                  {[
                    'Once daily (OD)',
                    'Twice daily (BD)',
                    'Three times daily (TDS)',
                    'Four times daily (QDS)',
                    'Every 6 hours (Q6H)',
                    'Every 8 hours (Q8H)',
                    'Every 12 hours (Q12H)',
                    'STAT (once only)',
                    'PRN (as needed)',
                    'Nightly (ON)',
                  ].map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2">
                <label className={labelCls}>Special Instructions</label>
                <input
                  type="text"
                  placeholder="e.g. With food, monitor potassium..."
                  className={fieldCls}
                  value={medForm.instructions}
                  onChange={(e) =>
                    setMedForm((f) => ({
                      ...f,
                      instructions: e.target.value,
                    }))
                  }
                />
              </div>
            </div>

            <ErrorBox msg={medError} />

            <button
              onClick={handleSaveMedication}
              disabled={isCreating}
              className="mt-4 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium py-2 px-5 rounded-md disabled:opacity-50 transition-colors"
            >
              {isCreating ? 'Saving...' : 'Add Medication'}
            </button>

            <RecordedList
              items={medicationItems}
              emptyLabel="No medications ordered yet."
            />
          </div>

          {/* Care Plan */}
          <div className="border-t border-gray-100 pt-6">
            <h2 className="text-lg font-semibold text-gray-800 mb-1">
              Care Plan
            </h2>
            <p className="text-sm text-gray-500 mb-4">
              Document the overall management and follow-up plan.
            </p>

            {carePlanItem ? (
              <div className="bg-green-50 border border-green-200 rounded-md p-4">
                <div className="font-medium text-gray-800 text-sm">
                  {carePlanItem.display}
                </div>
                <div className="text-sm text-gray-600 mt-1">
                  {carePlanItem.note}
                </div>
                <div className="text-xs text-green-700 mt-2">
                  Care plan saved (ID: {carePlanItem.id})
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-4">
                  <div>
                    <label className={labelCls}>Plan Title</label>
                    <input
                      type="text"
                      placeholder="e.g. HFrEF Management Plan"
                      className={fieldCls}
                      value={carePlanForm.title}
                      onChange={(e) =>
                        setCarePlanForm((f) => ({
                          ...f,
                          title: e.target.value,
                        }))
                      }
                    />
                  </div>
                  <div>
                    <label className={labelCls}>
                      Plan Description <span className="text-red-500">*</span>
                    </label>
                    <textarea
                      rows={4}
                      placeholder="Describe the management goals, plan, referrals, and follow-up..."
                      className={fieldCls}
                      value={carePlanForm.description}
                      onChange={(e) =>
                        setCarePlanForm((f) => ({
                          ...f,
                          description: e.target.value,
                        }))
                      }
                    />
                  </div>
                </div>

                <ErrorBox msg={carePlanError} />

                <button
                  onClick={handleSaveCarePlan}
                  disabled={isCreating}
                  className="mt-4 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium py-2 px-5 rounded-md disabled:opacity-50 transition-colors"
                >
                  {isCreating ? 'Saving...' : 'Save Care Plan'}
                </button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
