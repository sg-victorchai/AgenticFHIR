import type { Procedure } from 'fhir/r5';
import React from 'react';
import { AiProvenancePanel } from './RecordDetails';
import { FilterPanel,Pagination,SortHeader } from './RecordsControls';
import { PAGE_SIZE,PROC_FILTERS } from './RecordsQuery';
import { Empty,ErrorState,ExpandToggle,fmt,Loading,StatusBadge,TD,TH } from './ResourceDisplay';
import { ResourceTabProps } from './ResourceTab';

export default function ProcedureTab({ data, view, onIntent }: ResourceTabProps<Procedure>) {
  const { resources: procedures, pagination: procBundle, loading: procLoading, error: procError } = data;
  const { showFilter, filterValues, currentPage, sortDir, expandedId, highlightId } = view;
  const onToggle = (id: string) => onIntent({ type: 'expand', id });

    return (
      <div>
        {showFilter && (
          <FilterPanel
            filters={PROC_FILTERS}
            values={filterValues}
            onChange={(values) => onIntent({ type: 'filter', values })}
          />
        )}
        <Pagination
          total={procBundle?.total}
          page={currentPage}
          pageSize={PAGE_SIZE}
          onChange={(page) => onIntent({ type: 'page', page })}
          links={procBundle?.link as Array<{ relation: string; url: string }>}
        />
        {procError ? (
          <ErrorState error={procError} />
        ) : procLoading ? (
          <Loading />
        ) : !procedures.length ? (
          <Empty />
        ) : (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <SortHeader
                    label="Date"
                    sortDir={sortDir}
                    onToggle={() =>
                      onIntent({ type: 'sort' })
                    }
                  />
                  {[
                    'Procedure',
                    'Status',
                    'Performer',
                    'Reason',
                    'Last Updated',
                  ].map((h) => (
                    <TH key={h}>{h}</TH>
                  ))}
                  <TH />
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-100">
                {procedures.map((proc: any) => (
                  <React.Fragment key={proc.id}>
                    <tr
                      id={`record-${proc.id}`}
                      className={`cursor-pointer transition-colors ${expandedId === proc.id || highlightId === proc.id ? 'bg-blue-50 border-l-4 border-blue-400' : 'hover:bg-gray-50'}`}
                      onClick={() => onToggle(proc.id)}
                    >
                      <TD>
                        {fmt(
                          proc.performedDateTime ||
                            proc.performedPeriod?.start ||
                            proc.occurrenceDateTime,
                        )}
                      </TD>
                      <TD>
                        {proc.code?.coding?.[0]?.display ||
                          proc.code?.text ||
                          '—'}
                      </TD>
                      <TD>
                        <StatusBadge status={proc.status} />
                      </TD>
                      <TD>
                        {proc.performer?.[0]?.actor?.display ||
                          proc.performer?.[0]?.actor?.reference ||
                          '—'}
                      </TD>
                      <TD>
                        {proc.reasonCode?.[0]?.text ||
                          proc.reasonCode?.[0]?.coding?.[0]?.display ||
                          proc.reason?.[0]?.concept?.text ||
                          proc.reason?.[0]?.concept?.coding?.[0]?.display ||
                          proc.reason?.[0]?.reference?.display ||
                          '—'}
                      </TD>
                      <TD>{fmt(proc.meta?.lastUpdated)}</TD>
                      <td className="px-4 py-3 text-right">
                        <ExpandToggle open={expandedId === proc.id} />
                      </td>
                    </tr>
                    {expandedId === proc.id && (
                      <tr>
                        <td
                          colSpan={7}
                          className="bg-blue-50 px-6 py-4 text-sm border-l-4 border-blue-400 border-b border-b-blue-200"
                        >
                          <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-gray-700">
                            <div>
                              <span className="font-medium">ID:</span>{' '}
                              {proc.id || '—'}
                            </div>
                            <div>
                              <span className="font-medium">Identifier:</span>{' '}
                              {proc.identifier?.[0]?.value || '—'}
                            </div>
                            <div>
                              <span className="font-medium">Category:</span>{' '}
                              {proc.category?.coding?.[0]?.display ||
                                proc.category?.text ||
                                proc.category?.[0]?.coding?.[0]?.display ||
                                '—'}
                            </div>
                            <div>
                              <span className="font-medium">
                                Status Reason:
                              </span>{' '}
                              {proc.statusReason?.coding?.[0]?.display ||
                                proc.statusReason?.text ||
                                '—'}
                            </div>
                            <div>
                              <span className="font-medium">Encounter:</span>{' '}
                              {proc.encounter?.reference || '—'}
                            </div>
                            <div>
                              <span className="font-medium">Location:</span>{' '}
                              {proc.location?.display ||
                                proc.location?.reference ||
                                '—'}
                            </div>
                            <div>
                              <span className="font-medium">Recorder:</span>{' '}
                              {proc.recorder?.display ||
                                proc.recorder?.reference ||
                                '—'}
                            </div>
                            <div>
                              <span className="font-medium">Asserter:</span>{' '}
                              {proc.asserter?.display ||
                                proc.asserter?.reference ||
                                '—'}
                            </div>
                            <div className="col-span-2">
                              <span className="font-medium">Performers:</span>{' '}
                              {proc.performer
                                ?.map((p: any) =>
                                  [
                                    p.function?.coding?.[0]?.display,
                                    p.actor?.display || p.actor?.reference,
                                  ]
                                    .filter(Boolean)
                                    .join(' — '),
                                )
                                .join('; ') || '—'}
                            </div>
                            <div className="col-span-2">
                              <span className="font-medium">Reason:</span>{' '}
                              {proc.reasonCode
                                ?.map(
                                  (r: any) => r.text || r.coding?.[0]?.display,
                                )
                                .filter(Boolean)
                                .join('; ') ||
                                proc.reason
                                  ?.map(
                                    (r: any) =>
                                      r.concept?.text ||
                                      r.concept?.coding?.[0]?.display ||
                                      r.reference?.display,
                                  )
                                  .filter(Boolean)
                                  .join('; ') ||
                                '—'}
                            </div>
                            <div>
                              <span className="font-medium">Body Site:</span>{' '}
                              {proc.bodySite
                                ?.map(
                                  (b: any) => b.coding?.[0]?.display || b.text,
                                )
                                .filter(Boolean)
                                .join(', ') || '—'}
                            </div>
                            <div>
                              <span className="font-medium">Outcome:</span>{' '}
                              {proc.outcome?.coding?.[0]?.display ||
                                proc.outcome?.text ||
                                '—'}
                            </div>
                            <div>
                              <span className="font-medium">Complication:</span>{' '}
                              {proc.complication
                                ?.map(
                                  (c: any) =>
                                    c.concept?.text ||
                                    c.concept?.coding?.[0]?.display ||
                                    c.reference?.display,
                                )
                                .filter(Boolean)
                                .join('; ') ||
                                proc.complicationDetail
                                  ?.map((c: any) => c.display || c.reference)
                                  .filter(Boolean)
                                  .join('; ') ||
                                '—'}
                            </div>
                            <div>
                              <span className="font-medium">Follow-up:</span>{' '}
                              {proc.followUp
                                ?.map(
                                  (f: any) => f.coding?.[0]?.display || f.text,
                                )
                                .filter(Boolean)
                                .join(', ') || '—'}
                            </div>
                            <div className="col-span-2">
                              <span className="font-medium">Used:</span>{' '}
                              {proc.usedCode
                                ?.map(
                                  (c: any) => c.coding?.[0]?.display || c.text,
                                )
                                .filter(Boolean)
                                .join(', ') ||
                                proc.used
                                  ?.map(
                                    (u: any) =>
                                      u.concept?.text || u.reference?.display,
                                  )
                                  .filter(Boolean)
                                  .join(', ') ||
                                '—'}
                            </div>
                            <div className="col-span-2">
                              <span className="font-medium">Note:</span>{' '}
                              {proc.note?.map((n: any) => n.text).join('; ') ||
                                '—'}
                            </div>
                          </div>
                          <AiProvenancePanel resource={proc} />
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination
          total={procBundle?.total}
          page={currentPage}
          pageSize={PAGE_SIZE}
          onChange={(page) => onIntent({ type: 'page', page })}
          links={procBundle?.link as Array<{ relation: string; url: string }>}
        />
      </div>
    );
  
}
