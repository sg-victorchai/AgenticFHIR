import type { ServiceRequest } from 'fhir/r5';
import React from 'react';
import { AiProvenancePanel } from './RecordDetails';
import { FilterPanel,Pagination,SortHeader } from './RecordsControls';
import { PAGE_SIZE,SR_FILTERS } from './RecordsQuery';
import { Empty,ErrorState,ExpandToggle,fmt,Loading,StatusBadge,TD,TH } from './ResourceDisplay';
import { ResourceTabProps } from './ResourceTab';

export default function OrdersTab({ data, view, onIntent }: ResourceTabProps<ServiceRequest>) {
  const { resources: serviceRequests, pagination: srBundle, loading: srLoading, error: srError } = data;
  const { showFilter, filterValues, currentPage, sortDir, expandedId, highlightId } = view;
  const onToggle = (id: string) => onIntent({ type: 'expand', id });

    return (
      <div>
        {showFilter && (
          <FilterPanel
            filters={SR_FILTERS}
            values={filterValues}
            onChange={(values) => onIntent({ type: 'filter', values })}
          />
        )}
        <Pagination
          total={srBundle?.total}
          page={currentPage}
          pageSize={PAGE_SIZE}
          onChange={(page) => onIntent({ type: 'page', page })}
          links={srBundle?.link as Array<{ relation: string; url: string }>}
        />
        {srError ? (
          <ErrorState error={srError} />
        ) : srLoading ? (
          <Loading />
        ) : !serviceRequests.length ? (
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
                    'Order',
                    'Category',
                    'Status',
                    'Priority',
                    'Last Updated',
                  ].map((h) => (
                    <TH key={h}>{h}</TH>
                  ))}
                  <TH />
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-100">
                {serviceRequests.map((sr: any) => (
                  <React.Fragment key={sr.id}>
                    <tr
                      id={`record-${sr.id}`}
                      className={`cursor-pointer transition-colors ${expandedId === sr.id || highlightId === sr.id ? 'bg-blue-50 border-l-4 border-blue-400' : 'hover:bg-gray-50'}`}
                      onClick={() => onToggle(sr.id)}
                    >
                      <TD>{fmt(sr.authoredOn)}</TD>
                      <TD>
                        {sr.code?.coding?.[0]?.display || sr.code?.text || '—'}
                      </TD>
                      <TD>
                        {sr.category?.[0]?.coding?.[0]?.display ||
                          sr.category?.[0]?.coding?.[0]?.code ||
                          '—'}
                      </TD>
                      <TD>
                        <StatusBadge status={sr.status} />
                      </TD>
                      <TD>{sr.priority || '—'}</TD>
                      <TD>{fmt(sr.meta?.lastUpdated)}</TD>
                      <td className="px-4 py-3 text-right">
                        <ExpandToggle open={expandedId === sr.id} />
                      </td>
                    </tr>
                    {expandedId === sr.id && (
                      <tr>
                        <td
                          colSpan={7}
                          className="bg-blue-50 px-6 py-4 text-sm border-l-4 border-blue-400 border-b border-b-blue-200"
                        >
                          <div className="grid grid-cols-2 gap-2 text-gray-700">
                            <div>
                              <span className="font-medium">Requester:</span>{' '}
                              {sr.requester?.display ||
                                sr.requester?.reference ||
                                '—'}
                            </div>
                            <div>
                              <span className="font-medium">Performer:</span>{' '}
                              {sr.performer?.[0]?.display || '—'}
                            </div>
                            <div className="col-span-2">
                              <span className="font-medium">Note:</span>{' '}
                              {sr.note?.[0]?.text || '—'}
                            </div>
                            <div className="col-span-2">
                              <span className="font-medium">Reason:</span>{' '}
                              {sr.reasonCode?.[0]?.text ||
                                sr.reason?.[0]?.concept?.text ||
                                '—'}
                            </div>
                          </div>
                          <AiProvenancePanel resource={sr} />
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
          total={srBundle?.total}
          page={currentPage}
          pageSize={PAGE_SIZE}
          onChange={(page) => onIntent({ type: 'page', page })}
          links={srBundle?.link as Array<{ relation: string; url: string }>}
        />
      </div>
    );
  
}
