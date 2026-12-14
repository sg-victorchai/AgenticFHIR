import {
  MedicationDispense
} from 'fhir/r5';
import React from 'react';
import { formatDT } from './metadata';
import { EmptyNote, FilterBar, Section, StatusPill } from './ReadViews';

interface Props {
  medicationDispenses: MedicationDispense[];
  filterText: string;
  setFilterText: React.Dispatch<React.SetStateAction<string>>;
  setExpandedId: React.Dispatch<React.SetStateAction<string | null>>;
  expandedId: string | null;
  codeBadge: (coding?: { system?: string | undefined; code?: string | undefined; }[] | undefined) => string | null;
}

export function MedicationDispenseReadSection({ medicationDispenses, filterText, setFilterText, setExpandedId, expandedId, codeBadge }: Props) {
  return (
    <Section
      sectionKey="management"
      icon="💊"
      title="Medication Dispenses"
      count={medicationDispenses.length}
      isEditable={false}
      addLabel=""
      addForm={null}
    >
      <FilterBar value={filterText} onChange={setFilterText} />
      {(() => {
        const filtered = medicationDispenses.filter((disp) => {
          const text =
            (disp.medication as any)?.concept?.text || '';
          return text
            .toLowerCase()
            .includes(filterText.toLowerCase());
        });
        return filtered.length === 0 ? (
          <EmptyNote label="No medication dispenses recorded." />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-gray-400 border-b border-gray-100">
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  Drug
                </th>
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  Quantity
                </th>
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  Status
                </th>
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  Date
                </th>
                <th className="pb-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.map((disp) => (
                <React.Fragment key={disp.id}>
                  <tr
                    className="hover:bg-gray-50 cursor-pointer"
                    onClick={() =>
                      setExpandedId(
                        expandedId === disp.id
                          ? null
                          : (disp.id ?? null),
                      )
                    }
                  >
                    <td className="py-2.5 pr-4 font-semibold text-gray-800">
                      {(disp.medication as any)?.concept?.text ||
                        (disp.medication as any)?.concept
                          ?.coding?.[0]?.display ||
                        '—'}
                      {(() => {
                        const c = codeBadge(
                          (disp.medication as any)?.concept?.coding,
                        );
                        return c ? (
                          <span className="ml-2 text-xs font-mono text-gray-400">
                            [{c}]
                          </span>
                        ) : null;
                      })()}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-gray-600">
                      {disp.quantity?.value
                        ? `${disp.quantity.value} ${disp.quantity.unit || ''}`
                        : '—'}
                    </td>
                    <td className="py-2.5 pr-4">
                      <StatusPill status={disp.status} />
                    </td>
                    <td className="py-2.5 text-xs text-gray-400 whitespace-nowrap">
                      {formatDT(disp.whenHandedOver)}
                    </td>
                    <td className="py-2.5 text-xs text-gray-400">
                      {expandedId === disp.id ? '▲' : '▼'}
                    </td>
                  </tr>
                  {expandedId === disp.id && (
                    <tr>
                      <td
                        colSpan={5}
                        className="bg-blue-50 border-b border-blue-100 px-4 py-3"
                      >
                        <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                          {(disp.medication as any)?.concept
                            ?.coding?.[0]?.code && (
                              <div>
                                <span className="text-gray-500 font-medium">
                                  Med Code:
                                </span>{' '}
                                <span className="font-mono">
                                  {codeBadge(
                                    (disp.medication as any)?.concept
                                      ?.coding,
                                  ) ||
                                    (disp.medication as any)?.concept
                                      ?.coding?.[0]?.code}
                                </span>
                              </div>
                            )}
                          {disp.quantity && (
                            <div>
                              <span className="text-gray-500 font-medium">
                                Quantity:
                              </span>{' '}
                              {disp.quantity.value}{' '}
                              {disp.quantity.unit}
                            </div>
                          )}
                          {(disp as any).daysSupply?.value && (
                            <div>
                              <span className="text-gray-500 font-medium">
                                Days Supply:
                              </span>{' '}
                              {(disp as any).daysSupply.value}
                            </div>
                          )}
                          {disp.whenHandedOver && (
                            <div>
                              <span className="text-gray-500 font-medium">
                                When Handed Over:
                              </span>{' '}
                              {formatDT(disp.whenHandedOver)}
                            </div>
                          )}
                          {disp.note?.[0]?.text && (
                            <div className="col-span-2">
                              <span className="text-gray-500 font-medium">
                                Note:
                              </span>{' '}
                              {disp.note[0].text}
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
