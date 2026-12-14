import React from 'react';
import { EncounterDiagnosisView } from './EncounterDiagnosisView';
import { EncounterOverviewView } from './EncounterOverviewView';
import { EncounterParticipantView } from './EncounterParticipantView';
import { EncounterReasonView } from './EncounterReasonView';
import type { CustomEncounter, FormGroup, ReferenceOption } from './model';

export interface Props {
  group: FormGroup;
  formData: CustomEncounter;
  getEncounterTypeText: () => string;
  getClassDisplay: () => string;
  formatDate: (value?: string) => string;
  setFormData: React.Dispatch<React.SetStateAction<CustomEncounter>>;
  conditionOptions: ReferenceOption[];
}

export function EncounterViewSection({ group, formData, getEncounterTypeText, getClassDisplay, formatDate, setFormData, conditionOptions }: Props) {
  // Don't render diagnosis section if no data exists
  if (
    group.id === 'diagnosis' &&
    (!formData.diagnosis ||
      formData.diagnosis.length === 0 ||
      !formData.diagnosis[0]?.condition?.reference)
  ) {
    return null;
  }

  return (
    <div key={group.id} className="border-b border-gray-200 pb-4">
      <h3 className="text-lg font-medium text-gray-900 mb-3">
        {group.title}
      </h3>
      {group.description && (
        <p className="text-sm text-gray-500 mb-3">{group.description}</p>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {group.id === 'overview' && <EncounterOverviewView formData={formData} getEncounterTypeText={getEncounterTypeText} getClassDisplay={getClassDisplay} formatDate={formatDate} />}

        {group.id === 'diagnosis' && <EncounterDiagnosisView formData={formData} />}

        {group.id === 'participant' && <EncounterParticipantView formData={formData} formatDate={formatDate} />}

        {group.id === 'reason' && <EncounterReasonView formData={formData} setFormData={setFormData} conditionOptions={conditionOptions} />}
      </div>
    </div>
  );

}
