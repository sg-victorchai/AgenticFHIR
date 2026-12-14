import React, { useState } from 'react';
import { getOperationOutcomeMessage } from '../../../utils/fhirError';
import { SEVERITY_SNOMED, fieldCls, labelCls, nowFHIR } from './metadata';

import type { AddFormProps } from './types';

export const AddDiagnosisForm: React.FC<AddFormProps> = ({
  patientId,
  patientName,
  encounterId,
  createResource,
  isSaving,
  onDone,
}) => {
  const [form, setForm] = useState({
    diagnosis: '',
    snomedCode: '',
    severity: 'moderate',
    verification: 'confirmed',
  });
  const [err, setErr] = useState('');
  const handleSave = async () => {
    setErr('');
    if (!form.diagnosis.trim()) {
      setErr('Enter a diagnosis.');
      return;
    }
    const sev = SEVERITY_SNOMED[form.severity as keyof typeof SEVERITY_SNOMED];
    const cond = {
      resourceType: 'Condition' as const,
      clinicalStatus: {
        coding: [
          {
            system: 'http://terminology.hl7.org/CodeSystem/condition-clinical',
            code: 'active',
            display: 'Active',
          },
        ],
      },
      verificationStatus: {
        coding: [
          {
            system:
              'http://terminology.hl7.org/CodeSystem/condition-ver-status',
            code: form.verification,
            display:
              form.verification === 'confirmed' ? 'Confirmed' : 'Provisional',
          },
        ],
      },
      category: [
        {
          coding: [
            {
              system:
                'http://terminology.hl7.org/CodeSystem/condition-category',
              code: 'encounter-diagnosis',
              display: 'Encounter Diagnosis',
            },
          ],
        },
      ],
      severity: { coding: [{ system: 'http://snomed.info/sct', ...sev }] },
      code: {
        coding: form.snomedCode
          ? [
            {
              system: 'http://snomed.info/sct',
              code: form.snomedCode,
              display: form.diagnosis.trim(),
            },
          ]
          : [],
        text: form.diagnosis.trim(),
      },
      subject: { reference: `Patient/${patientId}`, display: patientName },
      encounter: { reference: `Encounter/${encounterId}` },
      onsetDateTime: nowFHIR(),
      recordedDate: nowFHIR().slice(0, 10),
    };
    const res = await createResource({
      resourceType: 'Condition',
      resource: cond as any,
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
        <div className="col-span-2">
          <label className={labelCls}>
            Diagnosis <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            placeholder="e.g. Acute decompensated heart failure"
            className={fieldCls}
            value={form.diagnosis}
            onChange={(e) =>
              setForm((s) => ({ ...s, diagnosis: e.target.value }))
            }
          />
        </div>
        <div>
          <label className={labelCls}>SNOMED Code (optional)</label>
          <input
            type="text"
            placeholder="e.g. 703328004"
            className={fieldCls}
            value={form.snomedCode}
            onChange={(e) =>
              setForm((s) => ({ ...s, snomedCode: e.target.value }))
            }
          />
        </div>
        <div>
          <label className={labelCls}>Severity</label>
          <select
            className={fieldCls}
            value={form.severity}
            onChange={(e) =>
              setForm((s) => ({ ...s, severity: e.target.value }))
            }
          >
            <option value="mild">Mild</option>
            <option value="moderate">Moderate</option>
            <option value="severe">Severe</option>
          </select>
        </div>
        <div>
          <label className={labelCls}>Verification</label>
          <select
            className={fieldCls}
            value={form.verification}
            onChange={(e) =>
              setForm((s) => ({ ...s, verification: e.target.value }))
            }
          >
            <option value="confirmed">Confirmed</option>
            <option value="provisional">Provisional</option>
          </select>
        </div>
      </div>
      {err && <p className="text-xs text-red-600">{err}</p>}
      <button
        onClick={handleSave}
        disabled={isSaving}
        className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium py-1.5 px-4 rounded-md disabled:opacity-50 transition-colors"
      >
        {isSaving ? 'Saving…' : 'Save Diagnosis'}
      </button>
    </div>
  );
};

