import {
  MedicationDispense,
  MedicationRequest,
  MedicationStatement
} from 'fhir/r5';
import React from 'react';
import { Section } from './ReadViews';

interface Props {
  medications: MedicationRequest[];
  medicationDispenses: MedicationDispense[];
  medicationStatements: MedicationStatement[];
  setActiveSection: React.Dispatch<React.SetStateAction<string>>;
}

export function MedicationsReadSection({ medications, medicationDispenses, medicationStatements, setActiveSection }: Props) {
  return (
    <Section
      sectionKey="medications"
      icon="Rx"
      title="Medications"
      count={
        medications.length +
        medicationDispenses.length +
        medicationStatements.length
      }
      isEditable={false}
      addLabel=""
      addForm={null}
    >
      <div className="grid grid-cols-3 gap-3">
        {[
          {
            label: 'Medication Requests',
            count: medications.length,
            section: 'medication-request',
            color: 'bg-purple-50 border-purple-200 text-purple-700',
          },
          {
            label: 'Medication Dispenses',
            count: medicationDispenses.length,
            section: 'medication-dispense',
            color: 'bg-indigo-50 border-indigo-200 text-indigo-700',
          },
          {
            label: 'Medication Statements',
            count: medicationStatements.length,
            section: 'medication-statement',
            color: 'bg-blue-50 border-blue-200 text-blue-700',
          },
        ].map(({ label, count, section, color }) => (
          <button
            key={label}
            onClick={() => setActiveSection(section)}
            className={`border rounded-lg p-3 text-left hover:opacity-80 transition-opacity ${color}`}
          >
            <div className="text-2xl font-bold">{count}</div>
            <div className="text-xs font-medium mt-0.5">
              {label}
            </div>
          </button>
        ))}
      </div>
    </Section>
  );
}
