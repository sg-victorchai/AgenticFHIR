import React from 'react';
import type { RecordedItem } from './metadata';
import { ErrorBox, RecordedList, fieldCls, labelCls } from './RecordedViews';

interface Props {
  vitalsItems: RecordedItem[];
  isEditingVitals: boolean;
  prepareVitalsEdit: () => void;
  vitalsForm: { spo2: string; hr: string; sbp: string; dbp: string; rr: string; temp: string; recordedAt: string; };
  setVitalsForm: React.Dispatch<React.SetStateAction<{ spo2: string; hr: string; sbp: string; dbp: string; rr: string; temp: string; recordedAt: string; }>>;
  vitalsError: string;
  handleSaveVitals: () => Promise<void>;
  isCreating: boolean;
  setIsEditingVitals: React.Dispatch<React.SetStateAction<boolean>>;
}

export function VitalsStep({ vitalsItems, isEditingVitals, prepareVitalsEdit, vitalsForm, setVitalsForm, vitalsError, handleSaveVitals, isCreating, setIsEditingVitals }: Props) {
  return (
    <div>
      <h2 className="text-lg font-semibold text-gray-800 mb-1">
        Vital Signs
      </h2>
      <p className="text-sm text-gray-500 mb-5">
        Record the patient's vital signs. Leave fields blank to skip.
      </p>

      {vitalsItems.length > 0 && !isEditingVitals ? (
        <div>
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Recorded Vitals ({vitalsItems.length})
            </h4>
            <button
              onClick={prepareVitalsEdit}
              className="text-xs font-semibold text-amber-600 border border-amber-300 px-3 py-1 rounded-md hover:bg-amber-50 transition-colors"
            >
              ✏️ Update Vitals
            </button>
          </div>
          <ul className="space-y-2">
            {vitalsItems.map((item) => (
              <li
                key={item.id}
                className="bg-blue-50 border border-blue-200 rounded-md px-3 py-2 text-sm flex items-center justify-between gap-2"
              >
                <span className="font-medium text-gray-700">
                  {item.display}
                </span>
                {item.note && (
                  <span className="text-gray-500 text-xs flex-shrink-0">
                    {item.note}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            <div>
              <label className={labelCls}>SpO₂ (%)</label>
              <input
                type="number"
                min="50"
                max="100"
                step="1"
                placeholder="e.g. 98"
                className={fieldCls}
                value={vitalsForm.spo2}
                onChange={(e) =>
                  setVitalsForm((f) => ({
                    ...f,
                    spo2: e.target.value,
                  }))
                }
              />
            </div>
            <div>
              <label className={labelCls}>Heart Rate (bpm)</label>
              <input
                type="number"
                min="20"
                max="300"
                step="1"
                placeholder="e.g. 72"
                className={fieldCls}
                value={vitalsForm.hr}
                onChange={(e) =>
                  setVitalsForm((f) => ({ ...f, hr: e.target.value }))
                }
              />
            </div>
            <div>
              <label className={labelCls}>Systolic BP (mmHg)</label>
              <input
                type="number"
                min="50"
                max="300"
                step="1"
                placeholder="e.g. 120"
                className={fieldCls}
                value={vitalsForm.sbp}
                onChange={(e) =>
                  setVitalsForm((f) => ({
                    ...f,
                    sbp: e.target.value,
                  }))
                }
              />
            </div>
            <div>
              <label className={labelCls}>Diastolic BP (mmHg)</label>
              <input
                type="number"
                min="20"
                max="200"
                step="1"
                placeholder="e.g. 80"
                className={fieldCls}
                value={vitalsForm.dbp}
                onChange={(e) =>
                  setVitalsForm((f) => ({
                    ...f,
                    dbp: e.target.value,
                  }))
                }
              />
            </div>
            <div>
              <label className={labelCls}>
                Resp. Rate (breaths/min)
              </label>
              <input
                type="number"
                min="4"
                max="60"
                step="1"
                placeholder="e.g. 16"
                className={fieldCls}
                value={vitalsForm.rr}
                onChange={(e) =>
                  setVitalsForm((f) => ({ ...f, rr: e.target.value }))
                }
              />
            </div>
            <div>
              <label className={labelCls}>Temperature (°C)</label>
              <input
                type="number"
                min="30"
                max="43"
                step="0.1"
                placeholder="e.g. 36.8"
                className={fieldCls}
                value={vitalsForm.temp}
                onChange={(e) =>
                  setVitalsForm((f) => ({
                    ...f,
                    temp: e.target.value,
                  }))
                }
              />
            </div>
          </div>

          <div className="mt-4">
            <label className={labelCls}>Recorded At</label>
            <input
              type="datetime-local"
              className={`${fieldCls} max-w-xs`}
              value={vitalsForm.recordedAt}
              onChange={(e) =>
                setVitalsForm((f) => ({
                  ...f,
                  recordedAt: e.target.value,
                }))
              }
            />
          </div>

          <ErrorBox msg={vitalsError} />

          <button
            onClick={handleSaveVitals}
            disabled={isCreating}
            className="mt-4 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium py-2 px-5 rounded-md disabled:opacity-50 transition-colors"
          >
            {isCreating
              ? 'Saving...'
              : vitalsItems.length > 0
                ? 'Update Vital Signs'
                : 'Save Vital Signs'}
          </button>
          {isEditingVitals && (
            <button
              onClick={() => setIsEditingVitals(false)}
              className="mt-2 ml-3 text-xs text-gray-500 hover:text-gray-700"
            >
              Cancel
            </button>
          )}

          <RecordedList
            items={vitalsItems}
            emptyLabel="No vitals recorded yet."
          />
        </>
      )}
    </div>
  );
}
