import React, { useState } from 'react';
import { getOperationOutcomeMessage } from '../../../utils/fhirError';
import { ROUTE_SNOMED, fieldCls, labelCls, nowFHIR } from './metadata';

import type { AddFormProps } from './types';

export const AddMedicationForm: React.FC<AddFormProps> = ({
  patientId,
  patientName,
  encounterId,
  createResource,
  isSaving,
  onDone,
}) => {
  const [form, setForm] = useState({
    drugName: '',
    dose: '',
    unit: 'mg',
    route: 'oral',
    frequency: '',
    instructions: '',
  });
  const [err, setErr] = useState('');
  const handleSave = async () => {
    setErr('');
    if (!form.drugName.trim()) {
      setErr('Enter a drug name.');
      return;
    }
    const parts = [
      form.dose ? `${form.dose} ${form.unit}` : '',
      form.route,
      form.frequency,
      form.instructions,
    ]
      .filter(Boolean)
      .join(' · ');
    const med = {
      resourceType: 'MedicationRequest' as const,
      status: 'active' as const,
      intent: 'order' as const,
      medication: { concept: { text: form.drugName.trim() } },
      subject: { reference: `Patient/${patientId}`, display: patientName },
      encounter: { reference: `Encounter/${encounterId}` },
      authoredOn: nowFHIR(),
      dosageInstruction: [
        {
          text: parts || form.drugName.trim(),
          route: {
            coding: [
              {
                system: 'http://snomed.info/sct',
                ...ROUTE_SNOMED[form.route as keyof typeof ROUTE_SNOMED],
              },
            ],
          },
          ...(form.dose
            ? {
              doseAndRate: [
                {
                  doseQuantity: {
                    value: +form.dose,
                    unit: form.unit,
                    system: 'http://unitsofmeasure.org',
                    code: form.unit,
                  },
                },
              ],
            }
            : {}),
        },
      ],
    };
    const res = await createResource({
      resourceType: 'MedicationRequest',
      resource: med as any,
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
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>
            Drug Name <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            placeholder="e.g. Furosemide"
            className={fieldCls}
            value={form.drugName}
            onChange={(e) =>
              setForm((s) => ({ ...s, drugName: e.target.value }))
            }
          />
        </div>
        <div className="flex gap-2">
          <div className="flex-1">
            <label className={labelCls}>Dose</label>
            <input
              type="text"
              placeholder="40"
              className={fieldCls}
              value={form.dose}
              onChange={(e) => setForm((s) => ({ ...s, dose: e.target.value }))}
            />
          </div>
          <div className="w-20">
            <label className={labelCls}>Unit</label>
            <select
              className={fieldCls}
              value={form.unit}
              onChange={(e) => setForm((s) => ({ ...s, unit: e.target.value }))}
            >
              {['mg', 'mcg', 'g', 'mL', 'units'].map((u) => (
                <option key={u}>{u}</option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label className={labelCls}>Route</label>
          <select
            className={fieldCls}
            value={form.route}
            onChange={(e) => setForm((s) => ({ ...s, route: e.target.value }))}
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
            value={form.frequency}
            onChange={(e) =>
              setForm((s) => ({ ...s, frequency: e.target.value }))
            }
          >
            <option value="">— Select —</option>
            {[
              'OD (once daily)',
              'BD (twice daily)',
              'TDS',
              'QDS',
              'Q6H',
              'Q8H',
              'STAT',
              'PRN',
            ].map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </div>
        <div className="col-span-2">
          <label className={labelCls}>Special Instructions</label>
          <input
            type="text"
            placeholder="e.g. With food, monitor K⁺…"
            className={fieldCls}
            value={form.instructions}
            onChange={(e) =>
              setForm((s) => ({ ...s, instructions: e.target.value }))
            }
          />
        </div>
      </div>
      {err && <p className="text-xs text-red-600">{err}</p>}
      <button
        onClick={handleSave}
        disabled={isSaving}
        className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium py-1.5 px-4 rounded-md disabled:opacity-50 transition-colors"
      >
        {isSaving ? 'Saving…' : 'Add Medication'}
      </button>
    </div>
  );
};

