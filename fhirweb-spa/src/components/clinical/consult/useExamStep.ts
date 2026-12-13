import React, { useState } from 'react';
import type { useCreateResourceMutation } from '../../../services/fhir/client';
import { getOperationOutcomeMessage } from '../../../utils/fhirError';
import type { RecordedItem } from './metadata';
import { BODY_SYSTEMS, nowFHIR } from './metadata';

interface Props {
  patientId: string | undefined;
  patientName: string;
  encounterId: string | undefined;
  createResource: ReturnType<typeof useCreateResourceMutation>[0];
  setExamItems: React.Dispatch<React.SetStateAction<RecordedItem[]>>;
}

export function useExamStep({ patientId, patientName, encounterId, createResource, setExamItems }: Props) {
  const [examForm, setExamForm] = useState({
    bodySystem: BODY_SYSTEMS[0].code,
    finding: '',
    isNormal: true,
  });
  const [examError, setExamError] = useState('');

  const handleSaveExam = async () => {
    setExamError('');
    if (!examForm.finding.trim()) {
      setExamError('Describe the examination finding.');
      return;
    }
    const system = BODY_SYSTEMS.find((s) => s.code === examForm.bodySystem)!;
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
            code: system.code,
            display: system.display,
          },
        ],
        text: system.display,
      },
      subject: { reference: `Patient/${patientId}`, display: patientName },
      encounter: { reference: `Encounter/${encounterId}` },
      effectiveDateTime: nowFHIR(),
      interpretation: examForm.isNormal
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
      valueString: examForm.finding.trim(),
    };
    const result = await createResource({
      resourceType: 'Observation',
      resource: obs as any,
    });
    if ('data' in result && result.data?.id) {
      setExamItems((prev) => [
        ...prev,
        {
          id: result.data!.id!,
          display: `[${system.display}] ${examForm.finding}`,
          note: examForm.isNormal ? 'Normal' : 'Abnormal',
        },
      ]);
      setExamForm((f) => ({ ...f, finding: '' }));
    } else {
      setExamError(
        getOperationOutcomeMessage('error' in result ? result.error : null) ||
        'Failed to save examination finding. Please try again.',
      );
    }
  };

  // ── INVESTIGATIONS ────────────────────────────────────────────────────────

  return { examForm, setExamForm, examError, handleSaveExam };
}
