import React, { useState } from 'react';
import { getOperationOutcomeMessage } from '../../../utils/fhirError';
import { fieldCls, labelCls, nowFHIR } from './metadata';

import type { AddFormProps } from './types';

export const AddCarePlanForm: React.FC<AddFormProps> = ({
  patientId,
  patientName,
  encounterId,
  createResource,
  isSaving,
  onDone,
}) => {
  const [form, setForm] = useState({ title: '', description: '' });
  const [err, setErr] = useState('');
  const handleSave = async () => {
    setErr('');
    if (!form.description.trim()) {
      setErr('Enter the care plan description.');
      return;
    }
    const cp = {
      resourceType: 'CarePlan' as const,
      status: 'active' as const,
      intent: 'order' as const,
      title: form.title.trim() || 'Care Plan',
      description: form.description.trim(),
      subject: { reference: `Patient/${patientId}`, display: patientName },
      encounter: { reference: `Encounter/${encounterId}` },
      created: nowFHIR().slice(0, 10),
      period: { start: nowFHIR() },
    };
    const res = await createResource({
      resourceType: 'CarePlan',
      resource: cp as any,
    });
    if ('data' in res) {
      onDone?.();
    } else {
      setErr(
        getOperationOutcomeMessage(res.error) ||
        'Failed to save. Please retry.',
      );
    }
  };
  return (
    <div className="space-y-3">
      <div>
        <label className={labelCls}>Plan Title</label>
        <input
          type="text"
          placeholder="e.g. HFrEF Management Plan"
          className={fieldCls}
          value={form.title}
          onChange={(e) => setForm((s) => ({ ...s, title: e.target.value }))}
        />
      </div>
      <div>
        <label className={labelCls}>
          Description / Goals <span className="text-red-500">*</span>
        </label>
        <textarea
          rows={3}
          placeholder="Outline management goals, plan, referrals, follow-up…"
          className={fieldCls}
          value={form.description}
          onChange={(e) =>
            setForm((s) => ({ ...s, description: e.target.value }))
          }
        />
      </div>
      {err && <p className="text-xs text-red-600">{err}</p>}
      <button
        onClick={handleSave}
        disabled={isSaving}
        className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium py-1.5 px-4 rounded-md disabled:opacity-50 transition-colors"
      >
        {isSaving ? 'Saving…' : 'Save Care Plan'}
      </button>
    </div>
  );
};

// ─── Main ─────────────────────────────────────────────────────────────────────

