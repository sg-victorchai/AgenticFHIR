import React, { useState } from 'react';
import type { useCreateResourceMutation } from '../../../services/fhir/client';
import { getOperationOutcomeMessage } from '../../../utils/fhirError';
import type { RecordedItem } from './metadata';
import { ROUTE_SNOMED, nowFHIR } from './metadata';

interface Props {
  patientId: string | undefined;
  patientName: string;
  encounterId: string | undefined;
  createResource: ReturnType<typeof useCreateResourceMutation>[0];
  setMedicationItems: React.Dispatch<React.SetStateAction<RecordedItem[]>>;
  setCarePlanItem: React.Dispatch<React.SetStateAction<RecordedItem | null>>;
}

export function useManagementStep({
  patientId,
  patientName,
  encounterId,
  createResource,
  setMedicationItems,
  setCarePlanItem,
}: Props) {
  const [medForm, setMedForm] = useState({
    drugName: '',
    dose: '',
    unit: 'mg',
    route: 'oral' as keyof typeof ROUTE_SNOMED,
    frequency: '',
    instructions: '',
  });
  const [medError, setMedError] = useState('');

  const [carePlanForm, setCarePlanForm] = useState({
    title: '',
    description: '',
  });
  const [carePlanError, setCarePlanError] = useState('');

  const handleSaveMedication = async () => {
    setMedError('');
    if (!medForm.drugName.trim()) {
      setMedError('Enter a drug name.');
      return;
    }
    const dosageParts = [
      medForm.dose ? `${medForm.dose} ${medForm.unit}` : '',
      medForm.route ? `${medForm.route}` : '',
      medForm.frequency || '',
      medForm.instructions || '',
    ].filter(Boolean);
    const dosageText = dosageParts.join(' · ');

    const medReq = {
      resourceType: 'MedicationRequest' as const,
      status: 'active' as const,
      intent: 'order' as const,
      medication: { concept: { text: medForm.drugName.trim() } },
      subject: { reference: `Patient/${patientId}`, display: patientName },
      encounter: { reference: `Encounter/${encounterId}` },
      authoredOn: nowFHIR(),
      dosageInstruction: [
        {
          text: dosageText || medForm.drugName.trim(),
          route: {
            coding: [
              {
                system: 'http://snomed.info/sct',
                ...ROUTE_SNOMED[medForm.route],
              },
            ],
          },
          ...(medForm.dose
            ? {
              doseAndRate: [
                {
                  doseQuantity: {
                    value: parseFloat(medForm.dose),
                    unit: medForm.unit,
                    system: 'http://unitsofmeasure.org',
                    code: medForm.unit,
                  },
                },
              ],
            }
            : {}),
        },
      ],
    };
    const result = await createResource({
      resourceType: 'MedicationRequest',
      resource: medReq as any,
    });
    if ('data' in result && result.data?.id) {
      setMedicationItems((prev) => [
        ...prev,
        {
          id: result.data!.id!,
          display: medForm.drugName.trim(),
          note: dosageText,
        },
      ]);
      setMedForm({
        drugName: '',
        dose: '',
        unit: 'mg',
        route: 'oral',
        frequency: '',
        instructions: '',
      });
    } else {
      setMedError(
        getOperationOutcomeMessage('error' in result ? result.error : null) ||
        'Failed to save medication. Please try again.',
      );
    }
  };

  const handleSaveCarePlan = async () => {
    setCarePlanError('');
    if (!carePlanForm.description.trim()) {
      setCarePlanError('Enter a care plan description.');
      return;
    }
    const cp = {
      resourceType: 'CarePlan' as const,
      status: 'active' as const,
      intent: 'order' as const,
      title: carePlanForm.title.trim() || 'Care Plan',
      description: carePlanForm.description.trim(),
      subject: { reference: `Patient/${patientId}`, display: patientName },
      encounter: { reference: `Encounter/${encounterId}` },
      created: nowFHIR().slice(0, 10),
      period: { start: nowFHIR() },
    };
    const result = await createResource({
      resourceType: 'CarePlan',
      resource: cp as any,
    });
    if ('data' in result && result.data?.id) {
      setCarePlanItem({
        id: result.data.id,
        display: cp.title,
        note: cp.description,
      });
      setCarePlanForm({ title: '', description: '' });
    } else {
      setCarePlanError(
        getOperationOutcomeMessage('error' in result ? result.error : null) ||
        'Failed to save care plan. Please try again.',
      );
    }
  };

  // ─── Step badge counts ─────────────────────────────────────────────────────

  // ─── Finish Consult ────────────────────────────────────────────────────────

  return {
    medForm,
    setMedForm,
    medError,
    carePlanForm,
    setCarePlanForm,
    carePlanError,
    handleSaveMedication,
    handleSaveCarePlan,
  };
}
