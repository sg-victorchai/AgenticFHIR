import React, { useState } from 'react';
import type { useCreateResourceMutation } from '../../../services/fhir/client';
import { getOperationOutcomeMessage } from '../../../utils/fhirError';
import type { RecordedItem } from './metadata';
import { SEVERITY_SNOMED, nowFHIR } from './metadata';

interface Props {
  patientId: string | undefined;
  patientName: string;
  encounterId: string | undefined;
  createResource: ReturnType<typeof useCreateResourceMutation>[0];
  setDiagnosisItems: React.Dispatch<React.SetStateAction<RecordedItem[]>>;
}

export function useAssessmentStep({ patientId, patientName, encounterId, createResource, setDiagnosisItems }: Props) {
  const [diagForm, setDiagForm] = useState({
    diagnosis: '',
    snomedCode: '',
    severity: 'moderate' as 'mild' | 'moderate' | 'severe',
    verification: 'confirmed' as 'confirmed' | 'provisional',
  });
  const [diagError, setDiagError] = useState('');

  const handleSaveDiagnosis = async () => {
    setDiagError('');
    if (!diagForm.diagnosis.trim()) {
      setDiagError('Enter a diagnosis.');
      return;
    }
    const condition = {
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
            code: diagForm.verification,
            display:
              diagForm.verification === 'confirmed'
                ? 'Confirmed'
                : 'Provisional',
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
      severity: {
        coding: [
          {
            system: 'http://snomed.info/sct',
            ...SEVERITY_SNOMED[diagForm.severity],
          },
        ],
      },
      code: {
        coding: diagForm.snomedCode
          ? [
            {
              system: 'http://snomed.info/sct',
              code: diagForm.snomedCode,
              display: diagForm.diagnosis.trim(),
            },
          ]
          : [],
        text: diagForm.diagnosis.trim(),
      },
      subject: { reference: `Patient/${patientId}`, display: patientName },
      encounter: { reference: `Encounter/${encounterId}` },
      onsetDateTime: nowFHIR(),
      recordedDate: nowFHIR().slice(0, 10),
    };
    const result = await createResource({
      resourceType: 'Condition',
      resource: condition as any,
    });
    if ('data' in result && result.data?.id) {
      setDiagnosisItems((prev) => [
        ...prev,
        {
          id: result.data!.id!,
          display: diagForm.diagnosis.trim(),
          note: `${SEVERITY_SNOMED[diagForm.severity].display} · ${diagForm.verification}`,
        },
      ]);
      setDiagForm((f) => ({ ...f, diagnosis: '', snomedCode: '' }));
    } else {
      setDiagError(
        getOperationOutcomeMessage('error' in result ? result.error : null) ||
        'Failed to save diagnosis. Please try again.',
      );
    }
  };

  // ── MANAGEMENT ────────────────────────────────────────────────────────────

  return { diagForm, setDiagForm, diagError, handleSaveDiagnosis };
}
