import React from 'react';
import type { RecordedItem, TabId } from './metadata';
import { ErrorBox, ExistingRecords, RecordedList, fieldCls, labelCls } from './RecordedViews';

interface Props {
  radOrderItems: RecordedItem[];
  isAddingMore: Record<TabId, boolean>;
  setIsAddingMore: React.Dispatch<React.SetStateAction<Record<TabId, boolean>>>;
  orderForm: { category: string; testName: string; priority: "routine" | "urgent" | "stat"; notes: string; };
  setOrderForm: React.Dispatch<React.SetStateAction<{ category: string; testName: string; priority: "routine" | "urgent" | "stat"; notes: string; }>>;
  ordersError: string;
  handleSaveOrder: () => Promise<void>;
  isCreating: boolean;
}

export function RadiologyStep({ radOrderItems, isAddingMore, setIsAddingMore, orderForm, setOrderForm, ordersError, handleSaveOrder, isCreating }: Props) {
  return (
    <div>
      <h2 className="text-lg font-semibold text-gray-800 mb-1">
        Radiology Orders
      </h2>
      <p className="text-sm text-gray-500 mb-5">
        Place radiology and imaging orders for this encounter.
      </p>

      {radOrderItems.length > 0 && !isAddingMore.rad ? (
        <ExistingRecords
          items={radOrderItems}
          label="Radiology Orders"
          onAddMore={() =>
            setIsAddingMore((m) => ({ ...m, rad: true }))
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Modality / Study</label>
              <input
                type="text"
                placeholder="e.g. Chest X-ray, CT Abdomen, MRI Brain..."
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
            <div className="md:col-span-2">
              <label className={labelCls}>Clinical Indication</label>
              <input
                type="text"
                placeholder="e.g. ?Pneumonia, rule out PE..."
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
            {isCreating ? 'Placing...' : 'Place Radiology Order'}
          </button>

          <RecordedList
            items={radOrderItems}
            emptyLabel="No radiology orders placed yet."
          />
        </>
      )}
    </div>
  );
}
