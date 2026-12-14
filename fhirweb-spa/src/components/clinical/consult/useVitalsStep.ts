import type { Observation } from 'fhir/r5';
import React, { useState } from 'react';
import type { useCreateResourceMutation } from '../../../services/fhir/client';
import { getOperationOutcomeMessage } from '../../../utils/fhirError';
import type { RecordedItem } from './metadata';
import { VITALS_PANEL_LOINC, VITAL_CODE_TO_FIELD, localNow, toFHIRDateTime } from './metadata';

interface Props {
  patientId: string | undefined;
  patientName: string;
  encounterId: string | undefined;
  createResource: ReturnType<typeof useCreateResourceMutation>[0];
  setRawVitals: React.Dispatch<React.SetStateAction<Observation[]>>;
  setVitalsItems: React.Dispatch<React.SetStateAction<RecordedItem[]>>;
  setIsEditingVitals: React.Dispatch<React.SetStateAction<boolean>>;
  rawVitals: Observation[];
}

export function useVitalsStep({ patientId, patientName, encounterId, createResource, setRawVitals, setVitalsItems, setIsEditingVitals, rawVitals }: Props) {
  const [vitalsForm, setVitalsForm] = useState({
    spo2: '',
    hr: '',
    sbp: '',
    dbp: '',
    rr: '',
    temp: '',
    recordedAt: localNow(),
  });
  const [vitalsError, setVitalsError] = useState('');

  const handleSaveVitals = async () => {
    setVitalsError('');
    const { spo2, hr, sbp, dbp, rr, temp, recordedAt } = vitalsForm;

    const vitalDefs = [
      { code: '59408-5', display: 'SpO₂', value: spo2, unit: '%', ucum: '%' },
      {
        code: '8867-4',
        display: 'Heart Rate',
        value: hr,
        unit: 'beats/min',
        ucum: '/min',
      },
      {
        code: '8480-6',
        display: 'Systolic BP',
        value: sbp,
        unit: 'mmHg',
        ucum: 'mm[Hg]',
      },
      {
        code: '8462-4',
        display: 'Diastolic BP',
        value: dbp,
        unit: 'mmHg',
        ucum: 'mm[Hg]',
      },
      {
        code: '9279-1',
        display: 'Respiratory Rate',
        value: rr,
        unit: 'breaths/min',
        ucum: '/min',
      },
      {
        code: '8310-5',
        display: 'Body Temperature',
        value: temp,
        unit: '°C',
        ucum: 'Cel',
      },
    ];

    const components = vitalDefs
      .filter(({ value }) => value && !isNaN(parseFloat(value)))
      .map(({ code, display, value, unit, ucum }) => ({
        code: { coding: [{ system: 'http://loinc.org', code, display }] },
        valueQuantity: {
          value: parseFloat(value),
          unit,
          system: 'http://unitsofmeasure.org',
          code: ucum,
        },
      }));

    if (components.length === 0) {
      setVitalsError('Enter at least one vital sign value.');
      return;
    }

    const effectiveDateTime = toFHIRDateTime(recordedAt);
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
    const result = await createResource({
      resourceType: 'Observation',
      resource: obs as any,
    });
    const savedObs = 'data' in result && result.data ? result.data : null;

    if (savedObs) {
      setRawVitals((prev) => [...prev, savedObs as Observation]);
      const displayItems: RecordedItem[] = (
        (savedObs as any).component || components
      ).map((comp: any) => {
        const name = comp.code?.coding?.[0]?.display || '?';
        const val = comp.valueQuantity?.value ?? '—';
        const unit = comp.valueQuantity?.unit || '';
        return {
          id: `${savedObs.id || 'new'}-${name}`,
          display: `${name}: ${val} ${unit}`.trim(),
        };
      });
      setVitalsItems(displayItems);
      setVitalsForm((f) => ({
        ...f,
        spo2: '',
        hr: '',
        sbp: '',
        dbp: '',
        rr: '',
        temp: '',
      }));
      setIsEditingVitals(false);
    } else {
      setVitalsError(
        getOperationOutcomeMessage('error' in result ? result.error : null) ||
        'Failed to save vital signs. Please try again.',
      );
    }
  };

  // ── PHYSICAL EXAM ─────────────────────────────────────────────────────────

  const prepareVitalsEdit = () => {
    const newForm = { ...vitalsForm };
    const latestPanelObs = [...rawVitals]
      .filter((o) => o.component?.length)
      .sort((a, b) =>
        (b.effectiveDateTime ?? '') > (a.effectiveDateTime ?? '') ? 1 : -1,
      )[0];
    if (latestPanelObs) {
      latestPanelObs.component?.forEach((comp) => {
        const code = comp.code?.coding?.[0]?.code || '';
        const field = VITAL_CODE_TO_FIELD[code];
        if (field && comp.valueQuantity?.value != null) {
          (newForm as any)[field] = String(comp.valueQuantity.value);
        }
      });
    } else {
      // backward compat: old individual observations — use latest per code
      const latestByCode: Record<string, Observation> = {};
      rawVitals.forEach((obs) => {
        const code = obs.code?.coding?.[0]?.code || '';
        const prev = latestByCode[code];
        if (
          !prev ||
          (obs.effectiveDateTime ?? '') > (prev.effectiveDateTime ?? '')
        )
          latestByCode[code] = obs;
      });
      Object.entries(latestByCode).forEach(([code, obs]) => {
        const field = VITAL_CODE_TO_FIELD[code];
        if (field && obs.valueQuantity?.value != null)
          (newForm as any)[field] = String(obs.valueQuantity.value);
      });
    }
    setVitalsForm(newForm);
    setIsEditingVitals(true);
  };

  // ── PHYSICAL EXAM ─────────────────────────────────────────────────────────

  return { vitalsForm, setVitalsForm, vitalsError, handleSaveVitals, prepareVitalsEdit };
}
