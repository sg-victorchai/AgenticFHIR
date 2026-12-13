import type { Observation } from 'fhir/r5';
import React from 'react';
import { AiProvenancePanel,ObservationReferencedResources } from './RecordDetails';
import { FilterPanel,Pagination,SortHeader } from './RecordsControls';
import { OBS_FILTERS,PAGE_SIZE } from './RecordsQuery';
import { Empty,ErrorState,ExpandToggle,fmt,getInterpretationBadge,Loading,StatusBadge,TD,TH } from './ResourceDisplay';
import { ResourceTabProps } from './ResourceTab';

export default function ObservationTab({ data, view, onIntent }: ResourceTabProps<Observation>) {
  const { resources: observations, pagination: obsBundle, loading: obsLoading, error: obsError } = data;
  const { showFilter, filterValues, currentPage, sortDir, expandedId, highlightId } = view;
  const onToggle = (id: string) => onIntent({ type: 'expand', id });

    const formatReferenceRange = (ranges?: any[]): string => {
      if (!ranges?.length) return '—';

      const first = ranges[0];
      const low = first?.low;
      const high = first?.high;

      if (low?.value != null || high?.value != null) {
        const lowText =
          low?.value != null
            ? `${low.value}${low.unit ? ` ${low.unit}` : ''}`
            : '—';
        const highText =
          high?.value != null
            ? `${high.value}${high.unit ? ` ${high.unit}` : ''}`
            : '—';
        return `${lowText} - ${highText}`;
      }

      return first?.text || '—';
    };

    return (
      <div>
        {showFilter && (
          <FilterPanel
            filters={OBS_FILTERS}
            values={filterValues}
            onChange={(values) => onIntent({ type: 'filter', values })}
          />
        )}
        <Pagination
          total={obsBundle?.total}
          page={currentPage}
          pageSize={PAGE_SIZE}
          onChange={(page) => onIntent({ type: 'page', page })}
          links={obsBundle?.link as Array<{ relation: string; url: string }>}
        />
        {obsError ? (
          <ErrorState error={obsError} />
        ) : obsLoading ? (
          <Loading />
        ) : !observations.length ? (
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
                    <TH>Code</TH>
                    <TH className="hidden md:table-cell">Value</TH>
                    <TH>Interpretation</TH>
                    <TH className="hidden md:table-cell">Category</TH>
                    <TH>Status</TH>
                    <TH className="hidden md:table-cell">Last Updated</TH>
                    <TH />
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-100">
                  {observations.map((obs: any) => {
                    const value = obs.valueQuantity
                      ? `${obs.valueQuantity.value} ${obs.valueQuantity.unit ?? ''}`.trim()
                      : obs.valueString ||
                        obs.valueCodeableConcept?.text ||
                        (obs.component?.length
                          ? `${obs.component.length} components`
                          : '—');
                    return (
                      <React.Fragment key={obs.id}>
                        <tr
                          id={`record-${obs.id}`}
                          className={`cursor-pointer transition-colors ${expandedId === obs.id || highlightId === obs.id ? 'bg-blue-50 border-l-4 border-blue-400' : 'hover:bg-gray-50'}`}
                          onClick={() => onToggle(obs.id)}
                        >
                          <TD>
                            {fmt(
                              obs.effectiveDateTime ||
                                obs.effectivePeriod?.start,
                            )}
                          </TD>
                          <TD>
                            {obs.code?.coding?.[0]?.display ||
                              obs.code?.text ||
                              obs.code?.coding?.[0]?.code ||
                              '—'}
                          </TD>
                          <TD className="hidden md:table-cell font-medium">
                            {value}
                          </TD>
                          <TD>
                            {(() => {
                              const interpretation =
                                getInterpretationBadge(obs);
                              return interpretation ? (
                                <span
                                  className={`inline-block text-xs font-medium px-2 py-1 rounded ${interpretation.bgColor}`}
                                >
                                  {interpretation.text}
                                </span>
                              ) : (
                                '—'
                              );
                            })()}
                          </TD>
                          <TD className="hidden md:table-cell">
                            {obs.category?.[0]?.coding?.[0]?.display ||
                              obs.category?.[0]?.text ||
                              '—'}
                          </TD>
                          <TD>
                            <StatusBadge status={obs.status} />
                          </TD>
                          <TD className="hidden md:table-cell">
                            {fmt(obs.meta?.lastUpdated)}
                          </TD>
                          <td className="px-4 py-3 text-right">
                            <ExpandToggle open={expandedId === obs.id} />
                          </td>
                        </tr>
                        {expandedId === obs.id && (
                          <tr>
                            <td
                              colSpan={7}
                              className="bg-blue-50 px-6 py-4 text-sm text-gray-700 border-l-4 border-blue-400 border-b border-b-blue-200"
                            >
                              <div className="mb-3">
                                <span className="font-medium">Code Text:</span>{' '}
                                {obs.code?.text ||
                                  obs.code?.coding?.[0]?.display ||
                                  '—'}
                              </div>
                              {obs.component?.length ? (
                                <div>
                                  <p className="font-medium mb-2">
                                    Components:
                                  </p>
                                  <table className="text-xs border border-gray-200 rounded">
                                    <thead className="bg-gray-100">
                                      <tr>
                                        <th className="px-3 py-1 text-left">
                                          Code
                                        </th>
                                        <th className="px-3 py-1 text-left">
                                          Value
                                        </th>
                                        <th className="px-3 py-1 text-left">
                                          Ref Range
                                        </th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {obs.component.map(
                                        (c: any, i: number) => (
                                          <tr
                                            key={i}
                                            className="border-t border-gray-200"
                                          >
                                            <td className="px-3 py-1">
                                              {c.code?.coding?.[0]?.display ||
                                                c.code?.text ||
                                                '—'}
                                            </td>
                                            <td className="px-3 py-1">
                                              {c.valueQuantity
                                                ? `${c.valueQuantity.value} ${c.valueQuantity.unit ?? ''}`.trim()
                                                : c.valueString || '—'}
                                            </td>
                                            <td className="px-3 py-1">
                                              {formatReferenceRange(
                                                c.referenceRange,
                                              )}
                                            </td>
                                          </tr>
                                        ),
                                      )}
                                    </tbody>
                                  </table>
                                </div>
                              ) : (
                                <div className="grid grid-cols-2 gap-2">
                                  <div>
                                    <span className="font-medium">Value:</span>{' '}
                                    {value}
                                  </div>
                                  <div>
                                    <span className="font-medium">
                                      Category:
                                    </span>{' '}
                                    {obs.category?.[0]?.coding?.[0]?.display ||
                                    obs.category?.[0]?.coding?.[0]?.code ? (
                                      obs.category[0]?.coding?.[0]?.display ||
                                      obs.category[0]?.coding?.[0]?.code
                                    ) : (
                                      <span className="text-gray-400 italic">
                                        (not specified)
                                      </span>
                                    )}
                                  </div>
                                  <div>
                                    <span className="font-medium">
                                      Reference Range:
                                    </span>{' '}
                                    {formatReferenceRange(obs.referenceRange)}
                                  </div>
                                  <div>
                                    <span className="font-medium">
                                      Interpretation:
                                    </span>{' '}
                                    {(() => {
                                      const interpretation =
                                        getInterpretationBadge(obs);
                                      return interpretation ? (
                                        <span
                                          className={`inline-block text-xs font-medium px-2 py-1 rounded ${interpretation.bgColor}`}
                                        >
                                          {interpretation.text}
                                        </span>
                                      ) : (
                                        '—'
                                      );
                                    })()}
                                  </div>
                                  <div className="col-span-2">
                                    <span className="font-medium">Note:</span>{' '}
                                    {obs.note?.[0]?.text || '—'}
                                  </div>
                                  {obs.hasMember?.length ||
                                  obs.derivedFrom?.length ? (
                                    <div className="col-span-2">
                                      <ObservationReferencedResources
                                        observation={obs}
                                      />
                                    </div>
                                  ) : null}
                                </div>
                              )}
                              <AiProvenancePanel resource={obs} />
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {/* Mobile Card View */}
            <div className="md:hidden space-y-3">
              {observations.map((obs: any) => (
                <div
                  key={obs.id}
                  className={`border rounded-lg shadow-sm hover:shadow-md transition-shadow ${expandedId === obs.id || highlightId === obs.id ? 'bg-blue-50 border-blue-400' : 'bg-white border-gray-200'}`}
                >
                  <div
                    onClick={() => onToggle(obs.id)}
                    className="p-4 cursor-pointer"
                  >
                    <div className="flex justify-between items-start gap-2 mb-3">
                      <div className="flex-1">
                        <p className="font-medium text-gray-900">
                          {obs.code?.coding?.[0]?.display ||
                            obs.code?.text ||
                            '—'}
                        </p>
                        <p className="text-xs text-gray-500 mt-1">
                          {fmt(obs.effectiveDateTime)}
                        </p>
                      </div>
                      <ExpandToggle open={expandedId === obs.id} />
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-sm">
                      <div>
                        <span className="text-gray-500 text-xs">Status</span>
                        <div className="mt-1">
                          <StatusBadge status={obs.status} />
                        </div>
                      </div>
                      <div>
                        <span className="text-gray-500 text-xs">
                          Interpretation
                        </span>
                        <div className="mt-1">
                          {(() => {
                            const interpretation = getInterpretationBadge(obs);
                            return interpretation ? (
                              <span
                                className={`inline-block text-xs font-medium px-2 py-1 rounded ${interpretation.bgColor}`}
                              >
                                {interpretation.text}
                              </span>
                            ) : (
                              <p className="text-gray-800 font-medium">—</p>
                            );
                          })()}
                        </div>
                      </div>
                      <div className="col-span-2">
                        <span className="text-gray-500 text-xs">Value</span>
                        <p className="text-gray-800 font-medium mt-1 line-clamp-2">
                          {obs.valueQuantity
                            ? `${obs.valueQuantity.value} ${obs.valueQuantity.unit ?? ''}`.trim()
                            : obs.valueString ||
                              obs.valueCodeableConcept?.coding?.[0]?.display ||
                              obs.valueCodeableConcept?.text ||
                              '—'}
                        </p>
                      </div>
                    </div>
                    <div className="mt-3 pt-3 border-t border-gray-200">
                      <p className="text-xs text-gray-500">
                        Last Updated: {fmt(obs.meta?.lastUpdated)}
                      </p>
                    </div>
                  </div>
                  {expandedId === obs.id && (
                    <div className="bg-blue-50 border-t border-blue-200 px-4 py-4 text-sm text-gray-700">
                      <div className="space-y-3">
                        <div>
                          <span className="font-medium">ID:</span> {obs.id}
                        </div>
                        <div>
                          <span className="font-medium">Code Text:</span>{' '}
                          {obs.code?.text ||
                            obs.code?.coding?.[0]?.display ||
                            '—'}
                        </div>
                        <div>
                          <span className="font-medium">Reference Range:</span>{' '}
                          {formatReferenceRange(obs.referenceRange)}
                        </div>
                        {obs.component?.length > 0 && (
                          <div className="mt-3 pt-3 border-t border-gray-200">
                            <p className="font-medium mb-2">Components:</p>
                            <div className="text-xs space-y-1">
                              {obs.component.map((c: any, i: number) => (
                                <div
                                  key={i}
                                  className="bg-white p-2 rounded border border-gray-200"
                                >
                                  <p className="font-medium">
                                    {c.code?.coding?.[0]?.display ||
                                      c.code?.text ||
                                      '—'}
                                  </p>
                                  <p>
                                    {c.valueQuantity
                                      ? `${c.valueQuantity.value} ${c.valueQuantity.unit ?? ''}`.trim()
                                      : c.valueString || '—'}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        <div>
                          <span className="font-medium">Note:</span>{' '}
                          {obs.note?.[0]?.text || '—'}
                        </div>
                      </div>
                      <AiProvenancePanel resource={obs} />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
        <Pagination
          total={obsBundle?.total}
          page={currentPage}
          pageSize={PAGE_SIZE}
          onChange={(page) => onIntent({ type: 'page', page })}
          links={obsBundle?.link as Array<{ relation: string; url: string }>}
        />
      </div>
    );
  
}
