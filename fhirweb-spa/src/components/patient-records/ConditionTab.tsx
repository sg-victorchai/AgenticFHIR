import type { Condition } from 'fhir/r5';
import React from 'react';
import { AiProvenancePanel } from './RecordDetails';
import { FilterPanel,Pagination,SortHeader } from './RecordsControls';
import { COND_FILTERS,PAGE_SIZE } from './RecordsQuery';
import { Empty,ErrorState,ExpandToggle,fmt,Loading,StatusBadge,TD,TH } from './ResourceDisplay';
import { ResourceTabProps } from './ResourceTab';

export default function ConditionTab({ data, view, onIntent }: ResourceTabProps<Condition>) {
  const { resources: conditions, pagination: condBundle, loading: condLoading, error: condError } = data;
  const { showFilter, filterValues, currentPage, sortDir, expandedId, highlightId } = view;
  const onToggle = (id: string) => onIntent({ type: 'expand', id });

    return (
      <div>
        {showFilter && (
          <FilterPanel
            filters={COND_FILTERS}
            values={filterValues}
            onChange={(values) => onIntent({ type: 'filter', values })}
          />
        )}
        <Pagination
          total={condBundle?.total}
          page={currentPage}
          pageSize={PAGE_SIZE}
          onChange={(page) => onIntent({ type: 'page', page })}
          links={condBundle?.link as Array<{ relation: string; url: string }>}
        />
        {condError ? (
          <ErrorState error={condError} />
        ) : condLoading ? (
          <Loading />
        ) : !conditions.length ? (
          <Empty />
        ) : (
          <>
            {/* Desktop Table View */}
            <div className="hidden md:block bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <SortHeader
                      label="Onset"
                      sortDir={sortDir}
                      onToggle={() =>
                        onIntent({ type: 'sort' })
                      }
                    />
                    {[
                      'Condition',
                      'Clinical Status',
                      'Severity',
                      'Category',
                      'Last Updated',
                    ].map((h) => (
                      <TH key={h}>{h}</TH>
                    ))}
                    <TH />
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-100">
                  {conditions.map((cond: any) => (
                    <React.Fragment key={cond.id}>
                      <tr
                        id={`record-${cond.id}`}
                        className={`cursor-pointer transition-colors ${expandedId === cond.id || highlightId === cond.id ? 'bg-blue-50 border-l-4 border-blue-400' : 'hover:bg-gray-50'}`}
                        onClick={() => onToggle(cond.id)}
                      >
                        <TD>{fmt(cond.onsetDateTime || cond.recordedDate)}</TD>
                        <TD>
                          {cond.code?.coding?.[0]?.display ||
                            cond.code?.text ||
                            '—'}
                        </TD>
                        <TD>
                          <StatusBadge
                            status={cond.clinicalStatus?.coding?.[0]?.code}
                          />
                        </TD>
                        <TD>
                          {cond.severity?.coding?.[0]?.display ||
                            cond.severity?.text ||
                            '—'}
                        </TD>
                        <TD>
                          {cond.category?.[0]?.coding?.[0]?.display ||
                            cond.category?.[0]?.text ||
                            '—'}
                        </TD>
                        <TD>{fmt(cond.meta?.lastUpdated)}</TD>
                        <td className="px-4 py-3 text-right">
                          <ExpandToggle open={expandedId === cond.id} />
                        </td>
                      </tr>
                      {expandedId === cond.id && (
                        <tr>
                          <td
                            colSpan={7}
                            className="bg-blue-50 px-6 py-4 text-sm text-gray-700 border-l-4 border-blue-400 border-b border-b-blue-200"
                          >
                            <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                              <div>
                                <span className="font-medium">ID:</span>{' '}
                                {cond.id}
                              </div>
                              <div>
                                <span className="font-medium">Code Text:</span>{' '}
                                {cond.code?.text ||
                                  cond.code?.coding?.[0]?.display ||
                                  '—'}
                              </div>
                              <div>
                                <span className="font-medium">
                                  Verification:
                                </span>{' '}
                                {cond.verificationStatus?.coding?.[0]?.code ||
                                  '—'}
                              </div>
                              <div>
                                <span className="font-medium">Recorded:</span>{' '}
                                {fmt(cond.recordedDate)}
                              </div>
                              <div>
                                <span className="font-medium">Recorder:</span>{' '}
                                {cond.recorder?.display ||
                                  cond.recorder?.reference ||
                                  '—'}
                              </div>
                              <div>
                                <span className="font-medium">Asserter:</span>{' '}
                                {cond.asserter?.display ||
                                  cond.asserter?.reference ||
                                  '—'}
                              </div>
                              <div>
                                <span className="font-medium">Encounter:</span>{' '}
                                {cond.encounter?.reference || '—'}
                              </div>
                              <div className="col-span-2">
                                <span className="font-medium">Body Site:</span>{' '}
                                {cond.bodySite
                                  ?.map(
                                    (b: any) =>
                                      b.coding?.[0]?.display || b.text,
                                  )
                                  .filter(Boolean)
                                  .join(', ') || '—'}
                              </div>
                              <div className="col-span-2">
                                <span className="font-medium">Note:</span>{' '}
                                {cond.note
                                  ?.map((n: any) => n.text)
                                  .join('; ') || '—'}
                              </div>
                              {cond.abatementDateTime && (
                                <div>
                                  <span className="font-medium">
                                    Abatement:
                                  </span>{' '}
                                  {fmt(cond.abatementDateTime)}
                                </div>
                              )}
                              {cond.stage?.length ? (
                                <div className="col-span-2">
                                  <span className="font-medium">Stage:</span>{' '}
                                  {cond.stage
                                    .map(
                                      (s: any) =>
                                        s.summary?.coding?.[0]?.display ||
                                        s.summary?.text,
                                    )
                                    .filter(Boolean)
                                    .join(', ')}
                                </div>
                              ) : null}
                            </div>
                            <AiProvenancePanel resource={cond} />
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Mobile Card View */}
            <div className="md:hidden space-y-3">
              {conditions.map((cond: any) => (
                <div
                  key={cond.id}
                  className={`border rounded-lg shadow-sm hover:shadow-md transition-shadow ${expandedId === cond.id || highlightId === cond.id ? 'bg-blue-50 border-blue-400' : 'bg-white border-gray-200'}`}
                >
                  <div
                    onClick={() => onToggle(cond.id)}
                    className="p-4 cursor-pointer"
                  >
                    <div className="flex justify-between items-start gap-2 mb-3">
                      <div className="flex-1">
                        <p className="font-medium text-gray-900">
                          {cond.code?.coding?.[0]?.display ||
                            cond.code?.text ||
                            '—'}
                        </p>
                        <p className="text-xs text-gray-500 mt-1">
                          {fmt(cond.onsetDateTime || cond.recordedDate)}
                        </p>
                      </div>
                      <ExpandToggle open={expandedId === cond.id} />
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-sm">
                      <div>
                        <span className="text-gray-500 text-xs">Status</span>
                        <div className="mt-1">
                          <StatusBadge
                            status={cond.clinicalStatus?.coding?.[0]?.code}
                          />
                        </div>
                      </div>
                      <div>
                        <span className="text-gray-500 text-xs">Severity</span>
                        <p className="text-gray-800 font-medium mt-1">
                          {cond.severity?.coding?.[0]?.display ||
                            cond.severity?.text ||
                            '—'}
                        </p>
                      </div>
                      <div>
                        <span className="text-gray-500 text-xs">Category</span>
                        <p className="text-gray-800 font-medium mt-1 line-clamp-2">
                          {cond.category?.[0]?.coding?.[0]?.display ||
                            cond.category?.[0]?.text ||
                            '—'}
                        </p>
                      </div>
                      <div>
                        <span className="text-gray-500 text-xs">
                          Verification
                        </span>
                        <p className="text-gray-800 font-medium mt-1">
                          {cond.verificationStatus?.coding?.[0]?.code || '—'}
                        </p>
                      </div>
                    </div>
                    <div className="mt-3 pt-3 border-t border-gray-200">
                      <p className="text-xs text-gray-500">
                        Last Updated: {fmt(cond.meta?.lastUpdated)}
                      </p>
                    </div>
                  </div>
                  {expandedId === cond.id && (
                    <div className="bg-blue-50 border-t border-blue-200 px-4 py-4 text-sm text-gray-700">
                      <div className="space-y-3">
                        <div>
                          <span className="font-medium">ID:</span> {cond.id}
                        </div>
                        <div>
                          <span className="font-medium">Code Text:</span>{' '}
                          {cond.code?.text ||
                            cond.code?.coding?.[0]?.display ||
                            '—'}
                        </div>
                        <div>
                          <span className="font-medium">Verification:</span>{' '}
                          {cond.verificationStatus?.coding?.[0]?.code || '—'}
                        </div>
                        <div>
                          <span className="font-medium">Recorded:</span>{' '}
                          {fmt(cond.recordedDate)}
                        </div>
                        <div>
                          <span className="font-medium">Recorder:</span>{' '}
                          {cond.recorder?.display ||
                            cond.recorder?.reference ||
                            '—'}
                        </div>
                        <div>
                          <span className="font-medium">Asserter:</span>{' '}
                          {cond.asserter?.display ||
                            cond.asserter?.reference ||
                            '—'}
                        </div>
                        <div>
                          <span className="font-medium">Encounter:</span>{' '}
                          {cond.encounter?.reference || '—'}
                        </div>
                        <div>
                          <span className="font-medium">Body Site:</span>{' '}
                          {cond.bodySite
                            ?.map((b: any) => b.coding?.[0]?.display || b.text)
                            .filter(Boolean)
                            .join(', ') || '—'}
                        </div>
                        <div>
                          <span className="font-medium">Note:</span>{' '}
                          {cond.note?.map((n: any) => n.text).join('; ') || '—'}
                        </div>
                        {cond.abatementDateTime && (
                          <div>
                            <span className="font-medium">Abatement:</span>{' '}
                            {fmt(cond.abatementDateTime)}
                          </div>
                        )}
                        {cond.stage?.length && (
                          <div>
                            <span className="font-medium">Stage:</span>{' '}
                            {cond.stage
                              .map(
                                (s: any) =>
                                  s.summary?.coding?.[0]?.display ||
                                  s.summary?.text,
                              )
                              .filter(Boolean)
                              .join(', ')}
                          </div>
                        )}
                      </div>
                      <AiProvenancePanel resource={cond} />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
        <Pagination
          total={condBundle?.total}
          page={currentPage}
          pageSize={PAGE_SIZE}
          onChange={(page) => onIntent({ type: 'page', page })}
          links={condBundle?.link as Array<{ relation: string; url: string }>}
        />
      </div>
    );
  
}
