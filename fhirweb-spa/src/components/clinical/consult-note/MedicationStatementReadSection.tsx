import {
  MedicationStatement
} from 'fhir/r5';
import React from 'react';
import { formatDT, formatDate } from './metadata';
import { EmptyNote, FilterBar, Section, StatusPill } from './ReadViews';

interface Props {
  medicationStatements: MedicationStatement[];
  filterText: string;
  setFilterText: React.Dispatch<React.SetStateAction<string>>;
  setExpandedId: React.Dispatch<React.SetStateAction<string | null>>;
  expandedId: string | null;
  codeBadge: (coding?: { system?: string | undefined; code?: string | undefined; }[] | undefined) => string | null;
}

export function MedicationStatementReadSection({ medicationStatements, filterText, setFilterText, setExpandedId, expandedId, codeBadge }: Props) {
  return (
    <Section
      sectionKey="management"
      icon="💊"
      title="Medication Statements"
      count={medicationStatements.length}
      isEditable={false}
      addLabel=""
      addForm={null}
    >
      <FilterBar value={filterText} onChange={setFilterText} />
      {(() => {
        const filtered = medicationStatements.filter((stmt) => {
          const text =
            (stmt.medication as any)?.concept?.text || '';
          return text
            .toLowerCase()
            .includes(filterText.toLowerCase());
        });
        return filtered.length === 0 ? (
          <EmptyNote label="No medication statements recorded." />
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
                  Date
                </th>
                <th className="pb-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.map((stmt) => (
                <React.Fragment key={stmt.id}>
                  <tr
                    className="hover:bg-gray-50 cursor-pointer"
                    onClick={() =>
                      setExpandedId(
                        expandedId === stmt.id
                          ? null
                          : (stmt.id ?? null),
                      )
                    }
                  >
                    <td className="py-2.5 pr-4 font-semibold text-gray-800">
                      {(stmt.medication as any)?.concept?.text ||
                        (stmt.medication as any)?.concept
                          ?.coding?.[0]?.display ||
                        '—'}
                      {(() => {
                        const c = codeBadge(
                          (stmt.medication as any)?.concept?.coding,
                        );
                        return c ? (
                          <span className="ml-2 text-xs font-mono text-gray-400">
                            [{c}]
                          </span>
                        ) : null;
                      })()}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-gray-600">
                      {stmt.dosage?.[0]?.text || '—'}
                    </td>
                    <td className="py-2.5 pr-4">
                      <StatusPill status={stmt.status} />
                    </td>
                    <td className="py-2.5 text-xs text-gray-400 whitespace-nowrap">
                      {formatDT((stmt as any).dateAsserted)}
                    </td>
                    <td className="py-2.5 text-xs text-gray-400">
                      {expandedId === stmt.id ? '▲' : '▼'}
                    </td>
                  </tr>
                  {expandedId === stmt.id && (
                    <tr>
                      <td
                        colSpan={5}
                        className="bg-blue-50 border-b border-blue-100 px-4 py-3"
                      >
                        <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                          {(stmt.medication as any)?.concept
                            ?.coding?.[0]?.code && (
                              <div>
                                <span className="text-gray-500 font-medium">
                                  Med Code:
                                </span>{' '}
                                <span className="font-mono">
                                  {codeBadge(
                                    (stmt.medication as any)?.concept
                                      ?.coding,
                                  ) ||
                                    (stmt.medication as any)?.concept
                                      ?.coding?.[0]?.code}
                                </span>
                              </div>
                            )}
                          {stmt.dosage?.[0]?.text && (
                            <div className="col-span-2">
                              <span className="text-gray-500 font-medium">
                                Dosage:
                              </span>{' '}
                              {stmt.dosage[0].text}
                            </div>
                          )}
                          {(stmt as any).effectivePeriod?.start && (
                            <div>
                              <span className="text-gray-500 font-medium">
                                Effective Start:
                              </span>{' '}
                              {formatDate(
                                (stmt as any).effectivePeriod.start,
                              )}
                            </div>
                          )}
                          {(stmt as any).effectivePeriod?.end && (
                            <div>
                              <span className="text-gray-500 font-medium">
                                Effective End:
                              </span>{' '}
                              {formatDate(
                                (stmt as any).effectivePeriod.end,
                              )}
                            </div>
                          )}
                          {stmt.note?.[0]?.text && (
                            <div className="col-span-2">
                              <span className="text-gray-500 font-medium">
                                Note:
                              </span>{' '}
                              {stmt.note[0].text}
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
