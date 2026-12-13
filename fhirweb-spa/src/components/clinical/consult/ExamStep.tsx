import React from 'react';
import type { RecordedItem, TabId } from './metadata';
import { BODY_SYSTEMS } from './metadata';
import { ErrorBox, ExistingRecords, RecordedList, fieldCls, labelCls } from './RecordedViews';

interface Props {
  examItems: RecordedItem[];
  isAddingMore: Record<TabId, boolean>;
  setIsAddingMore: React.Dispatch<React.SetStateAction<Record<TabId, boolean>>>;
  examForm: { bodySystem: string; finding: string; isNormal: boolean; };
  setExamForm: React.Dispatch<React.SetStateAction<{ bodySystem: string; finding: string; isNormal: boolean; }>>;
  examError: string;
  handleSaveExam: () => Promise<void>;
  isCreating: boolean;
}

export function ExamStep({ examItems, isAddingMore, setIsAddingMore, examForm, setExamForm, examError, handleSaveExam, isCreating }: Props) {
  return (
    <div>
      <h2 className="text-lg font-semibold text-gray-800 mb-1">
        Physical Examination
      </h2>
      <p className="text-sm text-gray-500 mb-5">
        Record findings by body system. Add one finding at a time.
      </p>

      {examItems.length > 0 && !isAddingMore.exam ? (
        <ExistingRecords
          items={examItems}
          label="Recorded Findings"
          onAddMore={() =>
            setIsAddingMore((m) => ({ ...m, exam: true }))
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Body System</label>
              <select
                className={fieldCls}
                value={examForm.bodySystem}
                onChange={(e) =>
                  setExamForm((f) => ({
                    ...f,
                    bodySystem: e.target.value,
                  }))
                }
              >
                {BODY_SYSTEMS.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.display}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Finding</label>
              <input
                type="text"
                placeholder="Describe the finding..."
                className={fieldCls}
                value={examForm.finding}
                onChange={(e) =>
                  setExamForm((f) => ({
                    ...f,
                    finding: e.target.value,
                  }))
                }
              />
            </div>
          </div>

          <div className="mt-4 flex gap-4">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="normality"
                checked={examForm.isNormal}
                onChange={() =>
                  setExamForm((f) => ({ ...f, isNormal: true }))
                }
                className="text-green-600"
              />
              <span className="text-sm text-gray-700">Normal</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="normality"
                checked={!examForm.isNormal}
                onChange={() =>
                  setExamForm((f) => ({ ...f, isNormal: false }))
                }
                className="text-red-500"
              />
              <span className="text-sm text-gray-700">Abnormal</span>
            </label>
          </div>

          <ErrorBox msg={examError} />

          <button
            onClick={handleSaveExam}
            disabled={isCreating}
            className="mt-4 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium py-2 px-5 rounded-md disabled:opacity-50 transition-colors"
          >
            {isCreating ? 'Saving...' : 'Add Finding'}
          </button>

          <RecordedList
            items={examItems}
            emptyLabel="No examination findings recorded yet."
          />
        </>
      )}
    </div>
  );
}
