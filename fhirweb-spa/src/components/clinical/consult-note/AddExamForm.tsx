import React, { useState } from 'react';
import { getOperationOutcomeMessage } from '../../../utils/fhirError';
import { BODY_SYSTEMS, fieldCls, labelCls, nowFHIR } from './metadata';

import type { AddFormProps } from './types';

export const AddExamForm: React.FC<AddFormProps> = ({
  patientId,
  patientName,
  encounterId,
  createResource,
  isSaving,
  onDone,
}) => {
  const [form, setForm] = useState({
    bodySystem: BODY_SYSTEMS[0].code,
    finding: '',
    isNormal: true,
  });
  const [err, setErr] = useState('');
  const handleSave = async () => {
    setErr('');
    if (!form.finding.trim()) {
      setErr('Enter the examination finding.');
      return;
    }
    const sys = BODY_SYSTEMS.find((s) => s.code === form.bodySystem)!;
    const obs = {
      resourceType: 'Observation' as const,
      status: 'final' as const,
      category: [
        {
          coding: [
            {
              system:
                'http://terminology.hl7.org/CodeSystem/observation-category',
              code: 'exam',
              display: 'Exam',
            },
          ],
        },
      ],
      code: {
        coding: [
          {
            system: 'http://snomed.info/sct',
            code: sys.code,
            display: sys.display,
          },
        ],
        text: sys.display,
      },
      subject: { reference: `Patient/${patientId}`, display: patientName },
      encounter: { reference: `Encounter/${encounterId}` },
      effectiveDateTime: nowFHIR(),
      interpretation: form.isNormal
        ? [
          {
            coding: [
              {
                system:
                  'http://terminology.hl7.org/CodeSystem/v3-ObservationInterpretation',
                code: 'N',
                display: 'Normal',
              },
            ],
          },
        ]
        : [
          {
            coding: [
              {
                system:
                  'http://terminology.hl7.org/CodeSystem/v3-ObservationInterpretation',
                code: 'A',
                display: 'Abnormal',
              },
            ],
          },
        ],
      valueString: form.finding.trim(),
    };
    const res = await createResource({
      resourceType: 'Observation',
      resource: obs as any,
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
          <label className={labelCls}>Body System</label>
          <select
            className={fieldCls}
            value={form.bodySystem}
            onChange={(e) =>
              setForm((s) => ({ ...s, bodySystem: e.target.value }))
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
            placeholder="Describe finding…"
            className={fieldCls}
            value={form.finding}
            onChange={(e) =>
              setForm((s) => ({ ...s, finding: e.target.value }))
            }
          />
        </div>
      </div>
      <div className="flex gap-4">
        {[
          { label: 'Normal', val: true, cls: 'text-green-700' },
          { label: 'Abnormal', val: false, cls: 'text-red-600' },
        ].map((o) => (
          <label
            key={o.label}
            className={`flex items-center gap-2 cursor-pointer text-sm ${o.cls}`}
          >
            <input
              type="radio"
              checked={form.isNormal === o.val}
              onChange={() => setForm((s) => ({ ...s, isNormal: o.val }))}
            />
            {o.label}
          </label>
        ))}
      </div>
      {err && <p className="text-xs text-red-600">{err}</p>}
      <button
        onClick={handleSave}
        disabled={isSaving}
        className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium py-1.5 px-4 rounded-md disabled:opacity-50 transition-colors"
      >
        {isSaving ? 'Saving…' : 'Add Finding'}
      </button>
    </div>
  );
};

