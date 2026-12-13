import {
  Procedure
} from 'fhir/r5';
import React from 'react';
import { formatDT } from './metadata';
import { EmptyNote, FilterBar, Section, StatusPill } from './ReadViews';

interface Props {
  procedures: Procedure[];
  filterText: string;
  setFilterText: React.Dispatch<React.SetStateAction<string>>;
  setExpandedId: React.Dispatch<React.SetStateAction<string | null>>;
  expandedId: string | null;
}

export function ProcedureReadSection({ procedures, filterText, setFilterText, setExpandedId, expandedId }: Props) {
  return (
    <Section
      sectionKey="procedure"
      icon="⚕️"
      title="Procedures"
      count={procedures.length}
      isEditable={false}
      addLabel=""
      addForm={null}
    >
      <FilterBar value={filterText} onChange={setFilterText} />
      {(() => {
        const filtered = procedures.filter((proc) => {
          const text =
            proc.code?.text ||
            proc.code?.coding?.[0]?.display ||
            '';
          return text
            .toLowerCase()
            .includes(filterText.toLowerCase());
        });
        return filtered.length === 0 ? (
          <EmptyNote label="No procedures recorded for this encounter." />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-gray-400 border-b border-gray-100">
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  Procedure
                </th>
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  Status
                </th>
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  Performed
                </th>
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  Notes
                </th>
                <th className="pb-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.map((proc) => (
                <React.Fragment key={proc.id}>
                  <tr
                    className="hover:bg-gray-50 cursor-pointer"
                    onClick={() =>
                      setExpandedId(
                        expandedId === proc.id
                          ? null
                          : (proc.id ?? null),
                      )
                    }
                  >
                    <td className="py-2.5 pr-4 font-semibold text-gray-800">
                      {proc.code?.text ||
                        proc.code?.coding?.[0]?.display ||
                        '—'}
                    </td>
                    <td className="py-2.5 pr-4">
                      <StatusPill status={proc.status} />
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-gray-400 whitespace-nowrap">
                      {formatDT(
                        (proc as any).occurrenceDateTime ||
                        proc.occurrencePeriod?.start,
                      )}
                    </td>
                    <td className="py-2.5 text-xs text-gray-600">
                      {proc.note?.[0]?.text || '—'}
                    </td>
                    <td className="py-2.5 text-xs text-gray-400">
                      {expandedId === proc.id ? '▲' : '▼'}
                    </td>
                  </tr>
                  {expandedId === proc.id && (
                    <tr>
                      <td
                        colSpan={5}
                        className="bg-blue-50 border-b border-blue-100 px-4 py-3"
                      >
                        <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                          {proc.code?.coding?.[0]?.code && (
                            <div>
                              <span className="text-gray-500 font-medium">
                                SNOMED Code:
                              </span>{' '}
                              <span className="font-mono">
                                {proc.code.coding[0].code}
                              </span>
                            </div>
                          )}
                          {(proc as any).location?.display && (
                            <div>
                              <span className="text-gray-500 font-medium">
                                Location:
                              </span>{' '}
                              {(proc as any).location.display}
                            </div>
                          )}
                          {proc.performer?.[0]?.actor?.display && (
                            <div>
                              <span className="text-gray-500 font-medium">
                                Performer:
                              </span>{' '}
                              {proc.performer[0].actor.display}
                            </div>
                          )}
                          {proc.note?.[0]?.text && (
                            <div className="col-span-2">
                              <span className="text-gray-500 font-medium">
                                Note:
                              </span>{' '}
                              {proc.note[0].text}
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
