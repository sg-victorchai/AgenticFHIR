import React from 'react';
import { EncounterDiagnosisEdit } from './EncounterDiagnosisEdit';
import { EncounterOverviewEdit } from './EncounterOverviewEdit';
import { EncounterParticipantEdit } from './EncounterParticipantEdit';
import { EncounterReasonEdit } from './EncounterReasonEdit';
import type { CustomEncounter, FormGroup, ReferenceOption } from './model';

export interface Props {
  group: FormGroup;
  formData: CustomEncounter;
  handleChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => void;
  formatDateForInput: (value?: string) => string;
  handleReferenceChange: (event: React.ChangeEvent<HTMLSelectElement>) => void;
  organizationOptions: ReferenceOption[];
  setFormData: React.Dispatch<React.SetStateAction<CustomEncounter>>;
  conditionOptions: ReferenceOption[];
  addParticipant: () => void;
  practitionerOptions: ReferenceOption[];
  removeParticipant: (index: number) => void;
}

export function EncounterEditSection({ group, formData, handleChange, formatDateForInput, handleReferenceChange, organizationOptions, setFormData, conditionOptions, addParticipant, practitionerOptions, removeParticipant }: Props) {
  return (
    <div key={group.id} className="border-b border-gray-200 pb-4">
      <h3 className="text-lg font-medium text-gray-900 mb-3">
        {group.title}
      </h3>
      {group.description && (
        <p className="text-sm text-gray-500 mb-3">{group.description}</p>
      )}

      {/* Render form fields based on group elements */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {group.id === 'overview' && <EncounterOverviewEdit formData={formData} handleChange={handleChange} formatDateForInput={formatDateForInput} handleReferenceChange={handleReferenceChange} organizationOptions={organizationOptions} />}

        {group.id === 'diagnosis' && <EncounterDiagnosisEdit formData={formData} setFormData={setFormData} conditionOptions={conditionOptions} />}

        {group.id === 'participant' && <EncounterParticipantEdit formData={formData} handleChange={handleChange} formatDateForInput={formatDateForInput} handleReferenceChange={handleReferenceChange} setFormData={setFormData} addParticipant={addParticipant} practitionerOptions={practitionerOptions} removeParticipant={removeParticipant} />}

        {group.id === 'reason' && <EncounterReasonEdit formData={formData} setFormData={setFormData} conditionOptions={conditionOptions} />}
      </div>
    </div>
  );

}
