import React from 'react';
import type { RecordedItem, TabId } from './metadata';
import { ErrorBox, ExistingRecords, RecordedList, fieldCls, labelCls } from './RecordedViews';

interface Props {
  diagnosisItems: RecordedItem[];
  isAddingMore: Record<TabId, boolean>;
  setIsAddingMore: React.Dispatch<React.SetStateAction<Record<TabId, boolean>>>;
  vitalsItems: RecordedItem[];
  examItems: RecordedItem[];
  labOrderItems: RecordedItem[];
  radOrderItems: RecordedItem[];
  diagForm: { diagnosis: string; snomedCode: string; severity: "moderate" | "mild" | "severe"; verification: "confirmed" | "provisional"; };
  setDiagForm: React.Dispatch<React.SetStateAction<{ diagnosis: string; snomedCode: string; severity: "moderate" | "mild" | "severe"; verification: "confirmed" | "provisional"; }>>;
  diagError: string;
  handleSaveDiagnosis: () => Promise<void>;
  isCreating: boolean;
}

export function AssessmentStep({ diagnosisItems, isAddingMore, setIsAddingMore, vitalsItems, examItems, labOrderItems, radOrderItems, diagForm, setDiagForm, diagError, handleSaveDiagnosis, isCreating }: Props) {
  return (
    <div>
      <h2 className="text-lg font-semibold text-gray-800 mb-1">
        Assessment / Diagnosis
      </h2>
      <p className="text-sm text-gray-500 mb-5">
        Record the clinical diagnosis for this encounter.
      </p>

      {diagnosisItems.length > 0 && !isAddingMore.assessment ? (
        <ExistingRecords
          items={diagnosisItems}
          label="Diagnoses"
          onAddMore={() =>
            setIsAddingMore((m) => ({ ...m, assessment: true }))
          }
        />
      ) : (
        <>
          {/* Summary of findings */}
          {(vitalsItems.length > 0 ||
            examItems.length > 0 ||
            labOrderItems.length + radOrderItems.length > 0) && (
              <div className="bg-gray-50 border border-gray-200 rounded-md p-3 mb-5 text-sm text-gray-600">
                <span className="font-medium text-gray-700">
                  Findings summary:{' '}
                </span>
                {vitalsItems.length} vital sign
                {vitalsItems.length !== 1 ? 's' : ''} &middot;{' '}
                {examItems.length} exam finding
                {examItems.length !== 1 ? 's' : ''} &middot;{' '}
                {labOrderItems.length + radOrderItems.length} order
                {labOrderItems.length + radOrderItems.length !== 1
                  ? 's'
                  : ''}{' '}
                placed
              </div>
            )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className={labelCls}>
                Diagnosis <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                placeholder="e.g. Acute decompensated heart failure"
                className={fieldCls}
                value={diagForm.diagnosis}
                onChange={(e) =>
                  setDiagForm((f) => ({
                    ...f,
                    diagnosis: e.target.value,
                  }))
                }
              />
            </div>
            <div>
              <label className={labelCls}>
                SNOMED Code{' '}
                <span className="text-gray-400 font-normal">
                  (optional)
                </span>
              </label>
              <input
                type="text"
                placeholder="e.g. 703328004"
                className={fieldCls}
                value={diagForm.snomedCode}
                onChange={(e) =>
                  setDiagForm((f) => ({
                    ...f,
                    snomedCode: e.target.value,
                  }))
                }
              />
            </div>
            <div>
              <label className={labelCls}>Verification Status</label>
              <select
                className={fieldCls}
                value={diagForm.verification}
                onChange={(e) =>
                  setDiagForm((f) => ({
                    ...f,
                    verification: e.target.value as any,
                  }))
                }
              >
                <option value="confirmed">Confirmed</option>
                <option value="provisional">Provisional</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Severity</label>
              <select
                className={fieldCls}
                value={diagForm.severity}
                onChange={(e) =>
                  setDiagForm((f) => ({
                    ...f,
                    severity: e.target.value as any,
                  }))
                }
              >
                <option value="mild">Mild</option>
                <option value="moderate">Moderate</option>
                <option value="severe">Severe</option>
              </select>
            </div>
          </div>

          <ErrorBox msg={diagError} />

          <button
            onClick={handleSaveDiagnosis}
            disabled={isCreating}
            className="mt-4 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium py-2 px-5 rounded-md disabled:opacity-50 transition-colors"
          >
            {isCreating ? 'Saving...' : 'Save Diagnosis'}
          </button>

          <RecordedList
            items={diagnosisItems}
            emptyLabel="No diagnoses recorded yet."
          />
        </>
      )}
    </div>
  );
}
