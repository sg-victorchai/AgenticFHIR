import React, { useState } from 'react';
import { getOperationOutcomeMessage } from '../../../utils/fhirError';
import { VITALS_PANEL_LOINC, VITAL_FIELD_META, fieldCls, labelCls, localNow, toFHIRDateTime } from './metadata';

import type { UpdateVitalsFormProps } from './types';

export const UpdateVitalsForm: React.FC<UpdateVitalsFormProps> = ({
  existingVitals,
  patientId,
  patientName,
  encounterId,
  createResource,
  isSaving,
  onDone,
}) => {
  const panelObs = [...existingVitals]
    .filter((o) => o.component?.length)
    .sort((a, b) =>
      (b.effectiveDateTime ?? '') > (a.effectiveDateTime ?? '') ? 1 : -1,
    )[0];

  const initialForm = VITAL_FIELD_META.reduce(
    (acc, f) => {
      if (panelObs) {
        const comp = panelObs.component?.find(
          (c) => c.code?.coding?.[0]?.code === f.loincCode,
        );
        acc[f.field] =
          comp?.valueQuantity?.value != null
            ? String(comp.valueQuantity.value)
            : '';
      } else {
        // backward compat: old individual observations
        const obs = existingVitals
          .filter((o) => o.code?.coding?.[0]?.code === f.loincCode)
          .sort((a, b) =>
            (b.effectiveDateTime ?? '') > (a.effectiveDateTime ?? '') ? 1 : -1,
          )[0];
        acc[f.field] =
          obs?.valueQuantity?.value != null
            ? String(obs.valueQuantity.value)
            : '';
      }
      return acc;
    },
    {} as Record<string, string>,
  );

  const [form, setForm] = useState<Record<string, string>>({
    ...initialForm,
    recordedAt: localNow(),
  });
  const [err, setErr] = useState('');

  const handleSave = async () => {
    setErr('');
    const effectiveDateTime = toFHIRDateTime(form.recordedAt);

    const components = VITAL_FIELD_META.map((meta) => {
      const val = form[meta.field];
      if (!val) return null;
      return {
        code: {
          coding: [
            {
              system: 'http://loinc.org',
              code: meta.loincCode,
              display: meta.label,
            },
          ],
        },
        valueQuantity: {
          value: parseFloat(val),
          unit: meta.unit,
          system: 'http://unitsofmeasure.org',
          code: meta.ucum,
        },
      };
    }).filter(Boolean);

    if (components.length === 0) {
      setErr('Enter at least one value.');
      return;
    }

    const obs = {
      resourceType: 'Observation' as const,
      status: 'final' as const,
      category: [
        {
          coding: [
            {
              system:
                'http://terminology.hl7.org/CodeSystem/observation-category',
              code: 'vital-signs',
              display: 'Vital Signs',
            },
          ],
        },
      ],
      code: {
        coding: [
          {
            system: 'http://loinc.org',
            code: VITALS_PANEL_LOINC,
            display: 'Vital signs panel',
          },
        ],
        text: 'Vital Signs',
      },
      subject: { reference: `Patient/${patientId}`, display: patientName },
      encounter: { reference: `Encounter/${encounterId}` },
      effectiveDateTime,
      component: components,
    };
    const res = await createResource({
      resourceType: 'Observation',
      resource: obs as any,
    });
    if ('data' in res) onDone?.();
    else
      setErr(getOperationOutcomeMessage(res.error) || 'Failed to save vitals.');
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-3">
        {VITAL_FIELD_META.map((f) => (
          <div key={f.field}>
            <label className={labelCls}>{f.label}</label>
            <input
              type="number"
              min={f.min}
              max={f.max}
              step={f.step}
              placeholder={f.ph}
              className={fieldCls}
              value={form[f.field]}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, [f.field]: e.target.value }))
              }
            />
          </div>
        ))}
      </div>
      <div>
        <label className={labelCls}>Recorded At</label>
        <input
          type="datetime-local"
          className={`${fieldCls} max-w-xs`}
          value={form.recordedAt}
          onChange={(e) =>
            setForm((prev) => ({ ...prev, recordedAt: e.target.value }))
          }
        />
      </div>
      {err && (
        <div className="bg-red-50 border border-red-300 text-red-700 rounded-md p-2 text-sm">
          {err}
        </div>
      )}
      <button
        onClick={handleSave}
        disabled={isSaving}
        className="bg-amber-600 hover:bg-amber-700 text-white text-sm font-medium py-2 px-5 rounded-md disabled:opacity-50 transition-colors"
      >
        {isSaving ? 'Saving...' : 'Update Vital Signs'}
      </button>
    </div>
  );
};

