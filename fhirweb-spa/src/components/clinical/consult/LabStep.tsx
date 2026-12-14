import React from 'react';
import type { RecordedItem, TabId } from './metadata';
import { LAB_CATEGORIES } from './metadata';
import { ErrorBox, ExistingRecords, RecordedList, fieldCls, labelCls } from './RecordedViews';

interface Props {
  labOrderItems: RecordedItem[];
  isAddingMore: Record<TabId, boolean>;
  setIsAddingMore: React.Dispatch<React.SetStateAction<Record<TabId, boolean>>>;
  orderForm: { category: string; testName: string; priority: "routine" | "urgent" | "stat"; notes: string; };
  setOrderForm: React.Dispatch<React.SetStateAction<{ category: string; testName: string; priority: "routine" | "urgent" | "stat"; notes: string; }>>;
  ordersError: string;
  handleSaveOrder: () => Promise<void>;
  isCreating: boolean;
}

export function LabStep({ labOrderItems, isAddingMore, setIsAddingMore, orderForm, setOrderForm, ordersError, handleSaveOrder, isCreating }: Props) {
  return (
    <div>
      <h2 className="text-lg font-semibold text-gray-800 mb-1">
        Lab Investigations
      </h2>
      <p className="text-sm text-gray-500 mb-5">
        Place laboratory investigation orders for this encounter.
      </p>

      {labOrderItems.length > 0 && !isAddingMore.lab ? (
        <ExistingRecords
          items={labOrderItems}
          label="Lab Orders"
          onAddMore={() =>
            setIsAddingMore((m) => ({ ...m, lab: true }))
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Category</label>
              <select
                className={fieldCls}
                value={orderForm.category}
                onChange={(e) =>
                  setOrderForm((f) => ({
                    ...f,
                    category: e.target.value,
                  }))
                }
              >
                {LAB_CATEGORIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.display}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>
                Test Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                placeholder="e.g. Full Blood Count, LFT, HbA1c..."
                className={fieldCls}
                value={orderForm.testName}
                onChange={(e) =>
                  setOrderForm((f) => ({
                    ...f,
                    testName: e.target.value,
                  }))
                }
              />
            </div>
            <div>
              <label className={labelCls}>Priority</label>
              <select
                className={fieldCls}
                value={orderForm.priority}
                onChange={(e) =>
                  setOrderForm((f) => ({
                    ...f,
                    priority: e.target.value as any,
                  }))
                }
              >
                <option value="routine">Routine</option>
                <option value="urgent">Urgent</option>
                <option value="stat">STAT</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Clinical Notes</label>
              <input
                type="text"
                placeholder="Optional clinical indication..."
                className={fieldCls}
                value={orderForm.notes}
                onChange={(e) =>
                  setOrderForm((f) => ({
                    ...f,
                    notes: e.target.value,
                  }))
                }
              />
            </div>
          </div>

          <ErrorBox msg={ordersError} />

          <button
            onClick={handleSaveOrder}
            disabled={isCreating}
            className="mt-4 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium py-2 px-5 rounded-md disabled:opacity-50 transition-colors"
          >
            {isCreating ? 'Placing...' : 'Place Lab Order'}
          </button>

          <RecordedList
            items={labOrderItems}
            emptyLabel="No lab orders placed yet."
          />
        </>
      )}
    </div>
  );
}
