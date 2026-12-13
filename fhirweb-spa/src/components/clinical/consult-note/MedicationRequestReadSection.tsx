import {
  MedicationRequest
} from 'fhir/r5';
import React from 'react';
import { AddMedicationForm } from './AddMedicationForm';
import { formatDT } from './metadata';
import { EmptyNote, FilterBar, Section, StatusPill } from './ReadViews';
import type { AddFormProps } from './types';

interface Props {
  medications: MedicationRequest[];
  isEditable: boolean;
  formProps: Omit<AddFormProps, "onDone">;
  filterText: string;
  setFilterText: React.Dispatch<React.SetStateAction<string>>;
  setExpandedId: React.Dispatch<React.SetStateAction<string | null>>;
  expandedId: string | null;
  codeBadge: (coding?: { system?: string | undefined; code?: string | undefined; }[] | undefined) => string | null;
}

export function MedicationRequestReadSection({ medications, isEditable, formProps, filterText, setFilterText, setExpandedId, expandedId, codeBadge }: Props) {
  return (
    <Section
      sectionKey="management"
      icon="💊"
      title="Medication Requests"
      count={medications.length}
      isEditable={isEditable}
      addLabel="Add Medication"
      addForm={<AddMedicationForm {...formProps} />}
    >
      <FilterBar value={filterText} onChange={setFilterText} />
      {(() => {
        const filtered = medications.filter((med) => {
          const text =
            (med.medication as any)?.concept?.text ||
            (med.medication as any)?.concept?.coding?.[0]
              ?.display ||
            '';
          return text
            .toLowerCase()
            .includes(filterText.toLowerCase());
        });
        return filtered.length === 0 ? (
          <EmptyNote label="No medication requests recorded." />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-gray-400 border-b border-gray-100">
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  Drug
                </th>
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  Dosage
                </th>
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  Status
                </th>
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  Ordered
                </th>
                <th className="pb-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.map((med) => (
                <React.Fragment key={med.id}>
                  <tr
                    className="hover:bg-gray-50 cursor-pointer"
                    onClick={() =>
                      setExpandedId(
                        expandedId === med.id
                          ? null
                          : (med.id ?? null),
                      )
                    }
                  >
                    <td className="py-2.5 pr-4 font-semibold text-gray-800">
                      {(med.medication as any)?.concept?.text ||
                        (med.medication as any)?.concept
                          ?.coding?.[0]?.display ||
                        '—'}
                      {(() => {
                        const c = codeBadge(
                          (med.medication as any)?.concept?.coding,
                        );
                        return c ? (
                          <span className="ml-2 text-xs font-mono text-gray-400">
                            [{c}]
                          </span>
                        ) : null;
                      })()}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-gray-600">
                      {med.dosageInstruction?.[0]?.text || '—'}
                    </td>
                    <td className="py-2.5 pr-4">
                      <StatusPill status={med.status} />
                    </td>
                    <td className="py-2.5 text-xs text-gray-400 whitespace-nowrap">
                      {formatDT(med.authoredOn)}
                    </td>
                    <td className="py-2.5 text-xs text-gray-400">
                      {expandedId === med.id ? '▲' : '▼'}
                    </td>
                  </tr>
                  {expandedId === med.id && (
                    <tr>
                      <td
                        colSpan={5}
                        className="bg-blue-50 border-b border-blue-100 px-4 py-3"
                      >
                        <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                          {(med.medication as any)?.concept
                            ?.coding?.[0]?.code && (
                              <div>
                                <span className="text-gray-500 font-medium">
                                  Med Code:
                                </span>{' '}
                                <span className="font-mono">
                                  {codeBadge(
                                    (med.medication as any)?.concept
                                      ?.coding,
                                  ) ||
                                    (med.medication as any)?.concept
                                      ?.coding?.[0]?.code}
                                </span>
                              </div>
                            )}
                          {med.dosageInstruction?.[0]?.text && (
                            <div className="col-span-2">
                              <span className="text-gray-500 font-medium">
                                Full Dosage:
                              </span>{' '}
                              {med.dosageInstruction[0].text}
                            </div>
                          )}
                          {med.dosageInstruction?.[0]?.route
                            ?.coding?.[0]?.display && (
                              <div>
                                <span className="text-gray-500 font-medium">
                                  Route:
                                </span>{' '}
                                {
                                  med.dosageInstruction[0].route
                                    .coding[0].display
                                }
                              </div>
                            )}
                          {med.dosageInstruction?.[0]
                            ?.doseAndRate?.[0]?.doseQuantity && (
                              <div>
                                <span className="text-gray-500 font-medium">
                                  Dose:
                                </span>{' '}
                                {
                                  med.dosageInstruction[0]
                                    .doseAndRate[0].doseQuantity.value
                                }{' '}
                                {
                                  med.dosageInstruction[0]
                                    .doseAndRate[0].doseQuantity.unit
                                }
                              </div>
                            )}
                          {med.note?.[0]?.text && (
                            <div className="col-span-2">
                              <span className="text-gray-500 font-medium">
                                Note:
                              </span>{' '}
                              {med.note[0].text}
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        );
      })()}
    </Section>
  );
}
