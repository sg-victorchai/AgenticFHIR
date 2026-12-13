import React, { useState } from 'react';
import { getOperationOutcomeMessage } from '../../../utils/fhirError';
import { INVESTIGATION_CATEGORIES, fieldCls, labelCls, nowFHIR } from './metadata';

import type { AddFormProps } from './types';

export const AddOrderForm: React.FC<AddFormProps> = ({
  patientId,
  patientName,
  encounterId,
  createResource,
  isSaving,
  onDone,
}) => {
  const [form, setForm] = useState({
    category: INVESTIGATION_CATEGORIES[0].code,
    testName: '',
    priority: 'routine',
    notes: '',
  });
  const [err, setErr] = useState('');
  const handleSave = async () => {
    setErr('');
    if (!form.testName.trim()) {
      setErr('Enter the test name.');
      return;
    }
    const cat = INVESTIGATION_CATEGORIES.find((c) => c.code === form.category)!;
    const sr = {
      resourceType: 'ServiceRequest' as const,
      status: 'active' as const,
      intent: 'order' as const,
      priority: form.priority as any,
      category: [
        {
          coding: [
            {
              system: 'http://snomed.info/sct',
              code: cat.code,
              display: cat.display,
            },
          ],
          text: cat.display,
        },
      ],
      code: {
        concept: {
          text: form.testName.trim(),
        },
      },
      subject: { reference: `Patient/${patientId}`, display: patientName },
      encounter: { reference: `Encounter/${encounterId}` },
      authoredOn: nowFHIR(),
      ...(form.notes ? { note: [{ text: form.notes }] } : {}),
    };
    const res = await createResource({
      resourceType: 'ServiceRequest',
      resource: sr as any,
    });
    if ('data' in res) {
      onDone?.();
    } else {
      setErr(
        getOperationOutcomeMessage(res.error) ||
        'Failed to place order. Please retry.',
      );
    }
  };
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Category</label>
          <select
            className={fieldCls}
            value={form.category}
            onChange={(e) =>
              setForm((s) => ({ ...s, category: e.target.value }))
            }
          >
            {INVESTIGATION_CATEGORIES.map((c) => (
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
            placeholder="e.g. Full Blood Count, ECG…"
            className={fieldCls}
            value={form.testName}
            onChange={(e) =>
              setForm((s) => ({ ...s, testName: e.target.value }))
            }
          />
        </div>
        <div>
          <label className={labelCls}>Priority</label>
          <select
            className={fieldCls}
            value={form.priority}
            onChange={(e) =>
              setForm((s) => ({ ...s, priority: e.target.value }))
            }
          >
            <option value="routine">Routine</option>
            <option value="urgent">Urgent</option>
            <option value="stat">STAT</option>
          </select>
        </div>
        <div>
          <label className={labelCls}>Clinical Indication</label>
          <input
            type="text"
            placeholder="Optional note…"
            className={fieldCls}
            value={form.notes}
            onChange={(e) => setForm((s) => ({ ...s, notes: e.target.value }))}
          />
        </div>
      </div>
      {err && <p className="text-xs text-red-600">{err}</p>}
      <button
        onClick={handleSave}
        disabled={isSaving}
        className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium py-1.5 px-4 rounded-md disabled:opacity-50 transition-colors"
      >
        {isSaving ? 'Saving…' : 'Place Order'}
      </button>
    </div>
  );
};

