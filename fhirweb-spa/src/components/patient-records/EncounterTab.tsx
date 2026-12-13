import type { Encounter } from 'fhir/r5';
import React from 'react';
import { AiProvenancePanel } from './RecordDetails';
import { FilterPanel,Pagination,SortHeader } from './RecordsControls';
import { ENC_FILTERS,PAGE_SIZE } from './RecordsQuery';
import { Empty,ErrorState,ExpandToggle,fmt,Loading,StatusBadge,TD,TH } from './ResourceDisplay';
import { ResourceTabProps } from './ResourceTab';

export default function EncounterTab({ data, view, onIntent }: ResourceTabProps<Encounter>) {
  const { resources: encounters, pagination: encBundle, loading: encLoading, error: encError } = data;
  const { showFilter, filterValues, currentPage, sortDir, expandedId, highlightId } = view;
  const onToggle = (id: string) => onIntent({ type: 'expand', id });

    return (
      <div>
        {showFilter && (
          <FilterPanel
            filters={ENC_FILTERS}
            values={filterValues}
            onChange={(values) => onIntent({ type: 'filter', values })}
          />
        )}
        <Pagination
          total={encBundle?.total}
          page={currentPage}
          pageSize={PAGE_SIZE}
          onChange={(page) => onIntent({ type: 'page', page })}
          links={encBundle?.link as Array<{ relation: string; url: string }>}
        />
        {encError ? (
          <ErrorState error={encError} />
        ) : encLoading ? (
          <Loading />
        ) : !encounters.length ? (
          <Empty />
        ) : (
          <>
            {/* Desktop Table View */}
            <div className="hidden md:block bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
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
                    <TH className="hidden md:table-cell">Type</TH>
                    <TH>Status</TH>
                    <TH className="hidden lg:table-cell">Chief Complaint</TH>
                    <TH className="hidden md:table-cell">Last Updated</TH>
                    <TH />
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-100">
                  {encounters.map((enc: any) => (
                    <React.Fragment key={enc.id}>
                      <tr
                        id={`record-${enc.id}`}
                        className={`cursor-pointer transition-colors ${expandedId === enc.id || highlightId === enc.id ? 'bg-blue-50 border-l-4 border-blue-400' : 'hover:bg-gray-50'}`}
                        onClick={() => onToggle(enc.id)}
                      >
                        <TD>
                          {fmt(enc.actualPeriod?.start || enc.period?.start)}
                        </TD>
                        <TD className="hidden md:table-cell">
                          {enc.type?.[0]?.text ||
                            enc.class?.[0]?.coding?.[0]?.display ||
                            '—'}
                        </TD>
                        <TD>
                          <StatusBadge status={enc.status} />
                        </TD>
                        <TD className="hidden lg:table-cell">
                          {enc.reason?.[0]?.value?.[0]?.concept?.text || '—'}
                        </TD>
                        <TD className="hidden md:table-cell">
                          {fmt(enc.meta?.lastUpdated)}
                        </TD>
                        <td className="px-4 py-3 text-right">
                          <ExpandToggle open={expandedId === enc.id} />
                        </td>
                      </tr>
                      {expandedId === enc.id && (
                        <tr>
                          <td
                            colSpan={6}
                            className="bg-blue-50 px-6 py-4 text-sm border-l-4 border-blue-400 border-b border-b-blue-200"
                          >
                            <div className="grid grid-cols-2 gap-2 text-gray-700">
                              <div>
                                <span className="font-medium">
                                  Encounter ID:
                                </span>{' '}
                                {enc.id}
                              </div>
                              <div>
                                <span className="font-medium">Identifier:</span>{' '}
                                {enc.identifier?.[0]?.value || '—'}
                              </div>
                              <div>
                                <span className="font-medium">Period:</span>{' '}
                                {fmt(
                                  enc.actualPeriod?.start || enc.period?.start,
                                )}{' '}
                                →{' '}
                                {fmt(enc.actualPeriod?.end || enc.period?.end)}
                              </div>
                              <div>
                                <span className="font-medium">Location:</span>{' '}
                                {enc.location
                                  ?.map(
                                    (l: any) =>
                                      l.location?.identifier?.value ||
                                      l.location?.reference ||
                                      '—',
                                  )
                                  .join(', ') || '—'}
                              </div>
                              <div className="col-span-2">
                                <span className="font-medium">
                                  Participants:
                                </span>{' '}
                                {enc.participant
                                  ?.map(
                                    (p: any) =>
                                      p.actor?.display ||
                                      p.actor?.reference ||
                                      '—',
                                  )
                                  .join(', ') || '—'}
                              </div>
                            </div>
                            <AiProvenancePanel resource={enc} />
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
              {encounters.map((enc: any) => (
                <div
                  key={enc.id}
                  className={`border rounded-lg shadow-sm hover:shadow-md transition-shadow ${expandedId === enc.id || highlightId === enc.id ? 'bg-blue-50 border-blue-400' : 'bg-white border-gray-200'}`}
                >
                  <div
                    onClick={() => onToggle(enc.id)}
                    className="p-4 cursor-pointer"
                  >
                    <div className="flex justify-between items-start gap-2 mb-3">
                      <div className="flex-1">
                        <p className="font-medium text-gray-900">
                          {fmt(enc.actualPeriod?.start || enc.period?.start)}
                        </p>
                        <p className="text-xs text-gray-500 mt-1">
                          {enc.type?.[0]?.text ||
                            enc.class?.[0]?.coding?.[0]?.display ||
                            '—'}
                        </p>
                      </div>
                      <ExpandToggle open={expandedId === enc.id} />
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-sm">
                      <div>
                        <span className="text-gray-500 text-xs">Status</span>
                        <div className="mt-1">
                          <StatusBadge status={enc.status} />
                        </div>
                      </div>
                      <div>
                        <span className="text-gray-500 text-xs">Type</span>
                        <p className="text-gray-800 font-medium mt-1 line-clamp-2">
                          {enc.type?.[0]?.text ||
                            enc.class?.[0]?.coding?.[0]?.display ||
                            '—'}
                        </p>
                      </div>
                      <div className="col-span-2">
                        <span className="text-gray-500 text-xs">
                          Chief Complaint
                        </span>
                        <p className="text-gray-800 font-medium mt-1 line-clamp-2">
                          {enc.reason?.[0]?.value?.[0]?.concept?.text || '—'}
                        </p>
                      </div>
                    </div>
                    <div className="mt-3 pt-3 border-t border-gray-200">
                      <p className="text-xs text-gray-500">
                        Last Updated: {fmt(enc.meta?.lastUpdated)}
                      </p>
                    </div>
                  </div>
                  {expandedId === enc.id && (
                    <div className="bg-blue-50 border-t border-blue-200 px-4 py-4 text-sm text-gray-700">
                      <div className="space-y-3">
                        <div>
                          <span className="font-medium">Encounter ID:</span>{' '}
                          {enc.id}
                        </div>
                        <div>
                          <span className="font-medium">Identifier:</span>{' '}
                          {enc.identifier?.[0]?.value || '—'}
                        </div>
                        <div>
                          <span className="font-medium">Period:</span>{' '}
                          {fmt(enc.actualPeriod?.start || enc.period?.start)} →{' '}
                          {fmt(enc.actualPeriod?.end || enc.period?.end)}
                        </div>
                        <div>
                          <span className="font-medium">Location:</span>{' '}
                          {enc.location
                            ?.map(
                              (l: any) =>
                                l.location?.identifier?.value ||
                                l.location?.reference ||
                                '—',
                            )
                            .join(', ') || '—'}
                        </div>
                        <div>
                          <span className="font-medium">Participants:</span>{' '}
                          {enc.participant
                            ?.map(
                              (p: any) =>
                                p.actor?.display || p.actor?.reference || '—',
                            )
                            .join(', ') || '—'}
                        </div>
                        <AiProvenancePanel resource={enc} />
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
        <Pagination
          total={encBundle?.total}
          page={currentPage}
          pageSize={PAGE_SIZE}
          onChange={(page) => onIntent({ type: 'page', page })}
          links={encBundle?.link as Array<{ relation: string; url: string }>}
        />
      </div>
    );
  
}
