import {
  DiagnosticReport,
  ServiceRequest
} from 'fhir/r5';
import React from 'react';
import { Section } from './ReadViews';

interface Props {
  serviceRequests: ServiceRequest[];
  labReports: DiagnosticReport[];
  radReports: DiagnosticReport[];
  labOrders: ServiceRequest[];
  radOrders: ServiceRequest[];
  setActiveSection: React.Dispatch<React.SetStateAction<string>>;
}

export function InvestigationsReadSection({ serviceRequests, labReports, radReports, labOrders, radOrders, setActiveSection }: Props) {
  return (
    <Section
      sectionKey="investigations"
      icon="Ix"
      title="Investigations"
      count={
        serviceRequests.length +
        labReports.length +
        radReports.length
      }
      isEditable={false}
      addLabel=""
      addForm={null}
    >
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          {
            label: 'Lab Orders',
            count: labOrders.length,
            section: 'lab-orders',
            color: 'bg-blue-50 border-blue-200 text-blue-700',
          },
          {
            label: 'Rad Orders',
            count: radOrders.length,
            section: 'rad-orders',
            color: 'bg-indigo-50 border-indigo-200 text-indigo-700',
          },
          {
            label: 'Lab Results',
            count: labReports.length,
            section: 'lab-results',
            color: 'bg-green-50 border-green-200 text-green-700',
          },
          {
            label: 'Rad Reports',
            count: radReports.length,
            section: 'rad-reports',
            color: 'bg-purple-50 border-purple-200 text-purple-700',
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
