import type { DiagnosticReport } from 'fhir/r5';
import React from 'react';
import { AiProvenancePanel,DiagnosticReportReferencedResources } from './RecordDetails';
import { FilterPanel,Pagination,SortHeader } from './RecordsControls';
import { DR_FILTERS,PAGE_SIZE } from './RecordsQuery';
import { Empty,ErrorState,ExpandToggle,fmt,Loading,StatusBadge,TD,TH } from './ResourceDisplay';
import { ResourceTabProps } from './ResourceTab';

export default function DiagnosticReportTab({ data, view, onIntent }: ResourceTabProps<DiagnosticReport>) {
  const { resources: reports, pagination: bundle, loading, error } = data;
  const { showFilter, filterValues, currentPage, sortDir, expandedId, highlightId } = view;
  const onToggle = (id: string) => onIntent({ type: 'expand', id });

    return (
      <div>
        {showFilter && (
          <FilterPanel
            filters={DR_FILTERS}
            values={filterValues}
            onChange={(values) => onIntent({ type: 'filter', values })}
          />
        )}
        <Pagination
          total={bundle?.total}
          page={currentPage}
          pageSize={PAGE_SIZE}
          onChange={(page) => onIntent({ type: 'page', page })}
          links={bundle?.link as Array<{ relation: string; url: string }>}
        />
        {error ? (
          <ErrorState error={error} />
        ) : loading ? (
          <Loading />
        ) : !reports.length ? (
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
                  <TH>Report</TH>
                  <TH className="hidden md:table-cell">Status</TH>
                  <TH className="hidden md:table-cell">Performer</TH>
                  <TH className="hidden md:table-cell">Last Updated</TH>
                  <TH />
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-100">
                {reports.map((dr: any) => (
                  <React.Fragment key={dr.id}>
                    <tr
                      id={`record-${dr.id}`}
                      className={`cursor-pointer transition-colors ${expandedId === dr.id || highlightId === dr.id ? 'bg-blue-50 border-l-4 border-blue-400' : 'hover:bg-gray-50'}`}
                      onClick={() => onToggle(dr.id)}
                    >
                      <TD>{fmt(dr.effectiveDateTime || dr.issued)}</TD>
                      <TD>
                        {dr.code?.text || dr.code?.coding?.[0]?.display || '—'}
                      </TD>
                      <TD className="hidden md:table-cell">
                        <StatusBadge status={dr.status} />
                      </TD>
                      <TD className="hidden md:table-cell">
                        {dr.performer?.[0]?.display || '—'}
                      </TD>
                      <TD className="hidden md:table-cell">
                        {fmt(dr.meta?.lastUpdated)}
                      </TD>
                      <td className="px-4 py-3 text-right">
                        <ExpandToggle open={expandedId === dr.id} />
                      </td>
                    </tr>
                    {expandedId === dr.id && (
                      <tr>
                        <td
                          colSpan={6}
                          className="bg-blue-50 px-6 py-4 text-sm border-l-4 border-blue-400 border-b border-b-blue-200"
                        >
                          <div className="flex flex-col gap-2 md:grid md:grid-cols-2 md:gap-2 text-gray-700 mb-3">
                            <div>
                              <span className="font-medium">Report ID:</span>{' '}
                              {dr.id}
                            </div>
                            <div>
                              <span className="font-medium">Issued:</span>{' '}
                              {fmt(dr.issued)}
                            </div>
                            <div className="md:col-span-2">
                              <span className="font-medium">Category:</span>{' '}
                              {dr.category
                                ?.map(
                                  (c: any) =>
                                    c.coding?.[0]?.display ||
                                    c.coding?.[0]?.code ||
                                    c.text,
                                )
                                .join(', ') || '—'}
                            </div>
                          </div>
                          {dr.result?.length ? (
                            <div className="mb-3">
                              <DiagnosticReportReferencedResources
                                report={dr}
                              />
                            </div>
                          ) : null}
                          <div>
                            <span className="font-medium">Conclusion:</span>{' '}
                            {dr.conclusion || '—'}
                          </div>
                          <AiProvenancePanel resource={dr} />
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
          total={bundle?.total}
          page={currentPage}
          pageSize={PAGE_SIZE}
          onChange={(page) => onIntent({ type: 'page', page })}
          links={bundle?.link as Array<{ relation: string; url: string }>}
        />
      </div>
    );
  
}
