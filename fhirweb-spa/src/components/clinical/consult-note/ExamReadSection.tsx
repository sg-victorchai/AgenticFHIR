import {
  Observation
} from 'fhir/r5';
import React from 'react';
import { AddExamForm } from './AddExamForm';
import { formatDT } from './metadata';
import { EmptyNote, FilterBar, Section } from './ReadViews';
import type { AddFormProps } from './types';

interface Props {
  examFindings: Observation[];
  isEditable: boolean;
  formProps: Omit<AddFormProps, "onDone">;
  filterText: string;
  setFilterText: React.Dispatch<React.SetStateAction<string>>;
  setExpandedId: React.Dispatch<React.SetStateAction<string | null>>;
  expandedId: string | null;
}

export function ExamReadSection({ examFindings, isEditable, formProps, filterText, setFilterText, setExpandedId, expandedId }: Props) {
  return (
    <Section
      sectionKey="exam"
      icon="E"
      title="Physical Examination"
      count={examFindings.length}
      isEditable={isEditable}
      addLabel="Add Finding"
      addForm={<AddExamForm {...formProps} />}
    >
      <FilterBar value={filterText} onChange={setFilterText} />
      {(() => {
        const filtered = examFindings.filter((obs) => {
          const text =
            obs.code?.text ||
            obs.code?.coding?.[0]?.display ||
            obs.valueString ||
            '';
          return text
            .toLowerCase()
            .includes(filterText.toLowerCase());
        });
        return filtered.length === 0 ? (
          <EmptyNote label="No examination findings recorded." />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-gray-400 border-b border-gray-100">
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  System
                </th>
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  Finding
                </th>
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  Result
                </th>
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  Time
                </th>
                <th className="pb-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.map((obs) => {
                const system =
                  obs.code?.text ||
                  obs.code?.coding?.[0]?.display ||
                  '—';
                const finding = obs.valueString || '—';
                const isNormal =
                  obs.interpretation?.[0]?.coding?.[0]?.code ===
                  'N';
                const loincCode = obs.code?.coding?.[0]?.code;
                const interpCode =
                  obs.interpretation?.[0]?.coding?.[0]?.code;
                return (
                  <React.Fragment key={obs.id}>
                    <tr
                      className="hover:bg-gray-50 cursor-pointer"
                      onClick={() =>
                        setExpandedId(
                          expandedId === obs.id
                            ? null
                            : (obs.id ?? null),
                        )
                      }
                    >
                      <td className="py-2.5 pr-4 font-semibold text-gray-700 whitespace-nowrap w-36">
                        {system}
                      </td>
                      <td className="py-2.5 pr-4 text-gray-800">
                        {finding}
                      </td>
                      <td className="py-2.5 pr-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${isNormal ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}
                        >
                          {isNormal ? '✓ Normal' : '! Abnormal'}
                        </span>
                      </td>
                      <td className="py-2.5 text-xs text-gray-400 whitespace-nowrap">
                        {formatDT(obs.effectiveDateTime)}
                      </td>
                      <td className="py-2.5 text-xs text-gray-400">
                        {expandedId === obs.id ? '▲' : '▼'}
                      </td>
                    </tr>
                    {expandedId === obs.id && (
                      <tr>
                        <td
                          colSpan={5}
                          className="bg-blue-50 border-b border-blue-100 px-4 py-3"
                        >
                          <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                            {loincCode && (
                              <div>
                                <span className="text-gray-500 font-medium">
                                  LOINC:
                                </span>{' '}
                                <span className="font-mono">
                                  {loincCode}
                                </span>
                              </div>
                            )}
                            {interpCode && (
                              <div>
                                <span className="text-gray-500 font-medium">
                                  Interpretation Code:
                                </span>{' '}
                                {interpCode}
                              </div>
                            )}
                            <div>
                              <span className="text-gray-500 font-medium">
                                Date/Time:
                              </span>{' '}
                              {formatDT(obs.effectiveDateTime)}
                            </div>
                            {obs.note?.[0]?.text && (
                              <div className="col-span-2">
                                <span className="text-gray-500 font-medium">
                                  Note:
                                </span>{' '}
                                {obs.note[0].text}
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
