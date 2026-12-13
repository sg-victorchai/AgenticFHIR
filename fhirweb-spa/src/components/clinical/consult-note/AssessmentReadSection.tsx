import {
  Condition
} from 'fhir/r5';
import React from 'react';
import { AddDiagnosisForm } from './AddDiagnosisForm';
import { formatDate } from './metadata';
import { EmptyNote, FilterBar, Section, StatusPill } from './ReadViews';
import type { AddFormProps } from './types';

interface Props {
  conditions: Condition[];
  isEditable: boolean;
  formProps: Omit<AddFormProps, "onDone">;
  filterText: string;
  setFilterText: React.Dispatch<React.SetStateAction<string>>;
  setExpandedId: React.Dispatch<React.SetStateAction<string | null>>;
  expandedId: string | null;
}

export function AssessmentReadSection({ conditions, isEditable, formProps, filterText, setFilterText, setExpandedId, expandedId }: Props) {
  return (
    <Section
      sectionKey="assessment"
      icon="Dx"
      title="Assessment / Diagnosis"
      count={conditions.length}
      isEditable={isEditable}
      addLabel="Add Diagnosis"
      addForm={<AddDiagnosisForm {...formProps} />}
    >
      <FilterBar value={filterText} onChange={setFilterText} />
      {(() => {
        const filtered = conditions.filter((cond) => {
          const text =
            cond.code?.text ||
            cond.code?.coding?.[0]?.display ||
            '';
          return text
            .toLowerCase()
            .includes(filterText.toLowerCase());
        });
        return filtered.length === 0 ? (
          <EmptyNote label="No diagnoses recorded." />
        ) : (
          <div className="space-y-2">
            {filtered.map((cond, i) => {
              const diagText =
                cond.code?.text ||
                cond.code?.coding?.[0]?.display ||
                '—';
              const sevCode = cond.severity?.coding?.[0]?.code;
              const sevText =
                sevCode === '24484000'
                  ? 'Severe'
                  : sevCode === '6736007'
                    ? 'Moderate'
                    : sevCode === '255604002'
                      ? 'Mild'
                      : undefined;
              const verifCode =
                cond.verificationStatus?.coding?.[0]?.code;
              const clinCode =
                cond.clinicalStatus?.coding?.[0]?.code;
              const accCls =
                sevText === 'Severe'
                  ? 'border-l-4 border-red-500'
                  : sevText === 'Moderate'
                    ? 'border-l-4 border-amber-400'
                    : 'border-l-4 border-gray-200';
              return (
                <div
                  key={cond.id}
                  className={`bg-gray-50 rounded-lg px-4 py-3 ${accCls} cursor-pointer hover:bg-gray-100 transition-colors`}
                  onClick={() =>
                    setExpandedId(
                      expandedId === cond.id
                        ? null
                        : (cond.id ?? null),
                    )
                  }
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-xs font-semibold text-gray-400 mr-2">
                        {i + 1}.
                      </span>
                      <span className="font-semibold text-gray-900 text-sm">
                        {diagText}
                      </span>
                      {cond.code?.coding?.[0]?.code && (
                        <span className="ml-2 text-xs font-mono text-gray-400">
                          [{cond.code.coding[0].code}]
                        </span>
                      )}
                    </div>
                    <div className="flex gap-1.5 flex-shrink-0 flex-wrap items-center justify-end">
                      {sevText && (
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${sevText === 'Severe' ? 'bg-red-100 text-red-700' : sevText === 'Moderate' ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-600'}`}
                        >
                          {sevText}
                        </span>
                      )}
                      {verifCode && (
                        <StatusPill status={verifCode} />
                      )}
                      {clinCode && <StatusPill status={clinCode} />}
                      <span className="text-xs text-gray-400 ml-1">
                        {expandedId === cond.id ? '▲' : '▼'}
                      </span>
                    </div>
                  </div>
                  <div className="text-xs text-gray-400 mt-1 ml-4">
                    Onset: {formatDate(cond.onsetDateTime)}
                  </div>
                  {expandedId === cond.id && (
                    <div className="mt-3 pt-3 border-t border-blue-100 bg-blue-50 -mx-4 -mb-3 px-4 pb-3 rounded-b-lg">
                      <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                        {cond.code?.coding?.[0]?.code && (
                          <div>
                            <span className="text-gray-500 font-medium">
                              Code:
                            </span>{' '}
                            <span className="font-mono">
                              {cond.code.coding[0].system?.includes(
                                'snomed',
                              )
                                ? 'SNOMED '
                                : ''}
                              {cond.code.coding[0].code}
                            </span>
                          </div>
                        )}
                        {cond.onsetDateTime && (
                          <div>
                            <span className="text-gray-500 font-medium">
                              Onset:
                            </span>{' '}
                            {formatDate(cond.onsetDateTime)}
                          </div>
                        )}
                        {(cond as any).recorder?.display && (
                          <div>
                            <span className="text-gray-500 font-medium">
                              Recorder:
                            </span>{' '}
                            {(cond as any).recorder.display}
                          </div>
                        )}
                        {cond.note?.[0]?.text && (
                          <div className="col-span-2">
                            <span className="text-gray-500 font-medium">
                              Note:
                            </span>{' '}
                            {cond.note[0].text}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        );
      })()}
    </Section>
  );
}
