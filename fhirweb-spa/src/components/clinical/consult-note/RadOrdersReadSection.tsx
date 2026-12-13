import {
  ServiceRequest
} from 'fhir/r5';
import React from 'react';
import { AddOrderForm } from './AddOrderForm';
import { formatDT } from './metadata';
import { EmptyNote, FilterBar, Section, StatusPill } from './ReadViews';
import type { AddFormProps } from './types';

interface Props {
  radOrders: ServiceRequest[];
  isEditable: boolean;
  formProps: Omit<AddFormProps, "onDone">;
  filterText: string;
  setFilterText: React.Dispatch<React.SetStateAction<string>>;
  setExpandedId: React.Dispatch<React.SetStateAction<string | null>>;
  expandedId: string | null;
  codeBadge: (coding?: { system?: string | undefined; code?: string | undefined; }[] | undefined) => string | null;
}

export function RadOrdersReadSection({ radOrders, isEditable, formProps, filterText, setFilterText, setExpandedId, expandedId, codeBadge }: Props) {
  return (
    <Section
      sectionKey="investigations"
      icon="📷"
      title="Radiology Orders"
      count={radOrders.length}
      isEditable={isEditable}
      addLabel="Place Radiology Order"
      addForm={<AddOrderForm {...formProps} />}
    >
      <FilterBar value={filterText} onChange={setFilterText} />
      {(() => {
        const filtered = radOrders.filter((sr) => {
          const text = (sr.code as any)?.concept?.text || '';
          return text
            .toLowerCase()
            .includes(filterText.toLowerCase());
        });
        return filtered.length === 0 ? (
          <EmptyNote label="No radiology orders placed for this encounter." />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-gray-400 border-b border-gray-100">
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  Study
                </th>
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  Priority
                </th>
                <th className="text-left pb-2 font-semibold uppercase tracking-wider">
                  Ordered
                </th>
                <th className="pb-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.map((sr) => (
                <React.Fragment key={sr.id}>
                  <tr
                    className="hover:bg-gray-50 cursor-pointer"
                    onClick={() =>
                      setExpandedId(
                        expandedId === sr.id
                          ? null
                          : (sr.id ?? null),
                      )
                    }
                  >
                    <td className="py-2.5 pr-4 font-semibold text-gray-800">
                      {(sr.code as any)?.concept?.text || '—'}
                      {(() => {
                        const c = codeBadge(
                          (sr.code as any)?.concept?.coding,
                        );
                        return c ? (
                          <span className="ml-2 text-xs font-mono text-gray-400">
                            [{c}]
                          </span>
                        ) : null;
                      })()}
                    </td>
                    <td className="py-2.5 pr-4">
                      <StatusPill
                        status={sr.priority || 'routine'}
                      />
                    </td>
                    <td className="py-2.5 text-xs text-gray-400 whitespace-nowrap">
                      {formatDT(sr.authoredOn)}
                    </td>
                    <td className="py-2.5 text-xs text-gray-400">
                      {expandedId === sr.id ? '▲' : '▼'}
                    </td>
                  </tr>
                  {expandedId === sr.id && (
                    <tr>
                      <td
                        colSpan={4}
                        className="bg-blue-50 border-b border-blue-100 px-4 py-3"
                      >
                        <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                          {(sr.code as any)?.concept?.coding?.[0]
                            ?.code && (
                              <div>
                                <span className="text-gray-500 font-medium">
                                  Order Code:
                                </span>{' '}
                                <span className="font-mono">
                                  {codeBadge(
                                    (sr.code as any)?.concept?.coding,
                                  ) ||
                                    (sr.code as any)?.concept
                                      ?.coding?.[0]?.code}
                                </span>
                              </div>
                            )}
                          <div>
                            <span className="text-gray-500 font-medium">
                              Category:
                            </span>{' '}
                            {sr.category?.[0]?.coding?.[0]
                              ?.display || '—'}
                          </div>
                          <div>
                            <span className="text-gray-500 font-medium">
                              Authored On:
                            </span>{' '}
                            {formatDT(sr.authoredOn)}
                          </div>
                          {sr.note?.[0]?.text && (
                            <div className="col-span-2">
                              <span className="text-gray-500 font-medium">
                                Notes:
                              </span>{' '}
                              {sr.note[0].text}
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
