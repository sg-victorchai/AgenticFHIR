import {
  CarePlan
} from 'fhir/r5';
import React from 'react';
import { AddCarePlanForm } from './AddCarePlanForm';
import { formatDate } from './metadata';
import { EmptyNote, FilterBar, Section, StatusPill } from './ReadViews';
import type { AddFormProps } from './types';

interface Props {
  carePlans: CarePlan[];
  isEditable: boolean;
  formProps: Omit<AddFormProps, "onDone">;
  filterText: string;
  setFilterText: React.Dispatch<React.SetStateAction<string>>;
  setExpandedId: React.Dispatch<React.SetStateAction<string | null>>;
  expandedId: string | null;
  codeBadge: (coding?: { system?: string | undefined; code?: string | undefined; }[] | undefined) => string | null;
}

export function CarePlanReadSection({ carePlans, isEditable, formProps, filterText, setFilterText, setExpandedId, expandedId, codeBadge }: Props) {
  return (
    <Section
      sectionKey="care-plan"
      icon="📝"
      title="Care Plan"
      count={carePlans.length}
      isEditable={isEditable}
      addLabel="Add Care Plan"
      addForm={<AddCarePlanForm {...formProps} />}
    >
      <FilterBar value={filterText} onChange={setFilterText} />
      {(() => {
        const filtered = carePlans.filter((cp) => {
          const text = cp.title || cp.description || '';
          return text
            .toLowerCase()
            .includes(filterText.toLowerCase());
        });
        return filtered.length === 0 ? (
          <EmptyNote label="No care plan recorded for this encounter." />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-gray-400 border-b border-gray-100">
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  Title
                </th>
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  Status
                </th>
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  Intent
                </th>
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  Created
                </th>
                <th className="pb-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.map((cp) => (
                <React.Fragment key={cp.id}>
                  <tr
                    className="hover:bg-gray-50 cursor-pointer"
                    onClick={() =>
                      setExpandedId(
                        expandedId === cp.id
                          ? null
                          : (cp.id ?? null),
                      )
                    }
                  >
                    <td className="py-2.5 pr-4 font-semibold text-gray-800">
                      {cp.title || 'Care Plan'}
                      {cp.category?.[0]?.coding?.[0]?.code && (
                        <span className="ml-2 text-xs font-mono text-gray-400">
                          [
                          {codeBadge(cp.category[0].coding) ||
                            cp.category[0].coding[0].code}
                          ]
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4">
                      <StatusPill status={cp.status} />
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-gray-500 capitalize">
                      {cp.intent || '—'}
                    </td>
                    <td className="py-2.5 text-xs text-gray-400 whitespace-nowrap">
                      {formatDate(cp.created)}
                    </td>
                    <td className="py-2.5 text-xs text-gray-400">
                      {expandedId === cp.id ? '▲' : '▼'}
                    </td>
                  </tr>
                  {expandedId === cp.id && (
                    <tr>
                      <td
                        colSpan={5}
                        className="bg-blue-50 border-b border-blue-100 px-4 py-3"
                      >
                        <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                          {cp.category?.[0]?.coding?.[0]?.code && (
                            <div>
                              <span className="text-gray-500 font-medium">
                                Category Code:
                              </span>{' '}
                              <span className="font-mono">
                                {codeBadge(cp.category[0].coding) ||
                                  cp.category[0].coding[0].code}
                              </span>
                            </div>
                          )}
                          {cp.period?.start && (
                            <div>
                              <span className="text-gray-500 font-medium">
                                Period Start:
                              </span>{' '}
                              {formatDate(cp.period.start)}
                            </div>
                          )}
                          {cp.period?.end && (
                            <div>
                              <span className="text-gray-500 font-medium">
                                Period End:
                              </span>{' '}
                              {formatDate(cp.period.end)}
                            </div>
                          )}
                          {cp.description && (
                            <div className="col-span-2">
                              <span className="text-gray-500 font-medium">
                                Description:
                              </span>{' '}
                              {cp.description}
                            </div>
                          )}
                          {cp.note?.[0]?.text && (
                            <div className="col-span-2">
                              <span className="text-gray-500 font-medium">
                                Note:
                              </span>{' '}
                              {cp.note[0].text}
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
