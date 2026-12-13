import {
  DiagnosticReport
} from 'fhir/r5';
import React from 'react';
import { formatDT } from './metadata';
import { EmptyNote, FilterBar, Section, StatusPill } from './ReadViews';

interface Props {
  radReports: DiagnosticReport[];
  filterText: string;
  setFilterText: React.Dispatch<React.SetStateAction<string>>;
  codeBadge: (coding?: { system?: string | undefined; code?: string | undefined; }[] | undefined) => string | null;
  setExpandedId: React.Dispatch<React.SetStateAction<string | null>>;
  expandedId: string | null;
}

export function RadReportsReadSection({ radReports, filterText, setFilterText, codeBadge, setExpandedId, expandedId }: Props) {
  return (
    <Section
      sectionKey="investigations"
      icon="📡"
      title="Radiology Reports"
      count={radReports.length}
      isEditable={false}
      addLabel=""
      addForm={null}
    >
      <FilterBar value={filterText} onChange={setFilterText} />
      {(() => {
        const filtered = radReports.filter((dr) => {
          const text =
            dr.code?.text || dr.code?.coding?.[0]?.display || '';
          return text
            .toLowerCase()
            .includes(filterText.toLowerCase());
        });
        return filtered.length === 0 ? (
          <EmptyNote label="No radiology reports available for this encounter." />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-gray-400 border-b border-gray-100">
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  Study
                </th>
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  Category
                </th>
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  Status
                </th>
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  Issued
                </th>
                <th className="pb-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.map((dr) => {
                const code = codeBadge(dr.code?.coding);
                const category =
                  dr.category?.[0]?.coding?.[0]?.display ||
                  dr.category?.[0]?.text ||
                  '—';
                const conclusionCodes = dr.conclusionCode
                  ?.map((cc) => cc.coding?.[0]?.display)
                  .filter(Boolean)
                  .join(', ');
                return (
                  <React.Fragment key={dr.id}>
                    <tr
                      className="hover:bg-gray-50 cursor-pointer"
                      onClick={() =>
                        setExpandedId(
                          expandedId === dr.id
                            ? null
                            : (dr.id ?? null),
                        )
                      }
                    >
                      <td className="py-2.5 pr-4 font-semibold text-gray-800">
                        {dr.code?.text ||
                          dr.code?.coding?.[0]?.display ||
                          'Radiology Report'}
                        {code && (
                          <span className="ml-2 text-xs font-mono text-gray-400">
                            [{code}]
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-gray-500">
                        {category}
                      </td>
                      <td className="py-2.5 pr-4">
                        <StatusPill status={dr.status} />
                      </td>
                      <td className="py-2.5 text-xs text-gray-400 whitespace-nowrap">
                        {formatDT(dr.issued)}
                      </td>
                      <td className="py-2.5 text-xs text-gray-400">
                        {expandedId === dr.id ? '▲' : '▼'}
                      </td>
                    </tr>
                    {expandedId === dr.id && (
                      <tr>
                        <td
                          colSpan={5}
                          className="bg-blue-50 border-b border-blue-100 px-4 py-3"
                        >
                          <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                            {dr.code?.coding?.map((c, i) => (
                              <div key={i}>
                                <span className="text-gray-500 font-medium">
                                  Code {i + 1}:
                                </span>{' '}
                                <span className="font-mono">
                                  {codeBadge([c]) || c.code}
                                </span>{' '}
                                {c.display && `— ${c.display}`}
                              </div>
                            ))}
                            {(dr.effectiveDateTime ||
                              (dr as any).effectivePeriod
                                ?.start) && (
                                <div>
                                  <span className="text-gray-500 font-medium">
                                    Effective:
                                  </span>{' '}
                                  {formatDT(
                                    dr.effectiveDateTime ||
                                    (dr as any).effectivePeriod
                                      ?.start,
                                  )}
                                </div>
                              )}
                            {dr.performer?.[0]?.display && (
                              <div>
                                <span className="text-gray-500 font-medium">
                                  Performer:
                                </span>{' '}
                                {dr.performer[0].display}
                              </div>
                            )}
                            {conclusionCodes && (
                              <div className="col-span-2">
                                <span className="text-gray-500 font-medium">
                                  Finding Codes:
                                </span>{' '}
                                {conclusionCodes}
                              </div>
                            )}
                            {dr.conclusion && (
                              <div className="col-span-2">
                                <span className="text-gray-500 font-medium">
                                  Conclusion:
                                </span>{' '}
                                {dr.conclusion}
                              </div>
                            )}
                            {dr.basedOn?.[0]?.reference && (
                              <div>
                                <span className="text-gray-500 font-medium">
                                  Based On:
                                </span>{' '}
                                <span className="font-mono text-xs">
                                  {dr.basedOn[0].reference}
                                </span>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        );
      })()}
    </Section>
  );
}
