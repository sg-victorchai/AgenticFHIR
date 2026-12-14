import type { CarePlan } from 'fhir/r5';
import { CarePlanDetails } from './CarePlanDetails';
import { CarePlanDisplay } from './CarePlanDisplay';
import { AiProvenancePanel } from './RecordDetails';
import { FilterPanel,Pagination } from './RecordsControls';
import { CP_FILTERS,PAGE_SIZE } from './RecordsQuery';
import { Empty,ErrorState,ExpandToggle,fmt,Loading,StatusBadge } from './ResourceDisplay';
import { ResourceTabProps } from './ResourceTab';

export default function CarePlanTab({ data, view, onIntent }: ResourceTabProps<CarePlan>) {
  const { resources: carePlans, pagination: cpBundle, loading: cpLoading, error: cpError } = data;
  const { showFilter, filterValues, currentPage, sortDir, expandedId, highlightId } = view;
  const onToggle = (id: string) => onIntent({ type: 'expand', id });

    return (
      <div>
        <div className="flex items-center gap-2 mb-2">
          <span className="text-xs text-gray-500">Period:</span>
          <button
            onClick={() => onIntent({ type: 'sort' })}
            className="text-xs px-2 py-1 border border-gray-300 rounded hover:bg-gray-50 text-gray-600"
          >
            {sortDir === 'desc' ? '↓ Newest first' : '↑ Oldest first'}
          </button>
        </div>
        {showFilter && (
          <FilterPanel
            filters={CP_FILTERS}
            values={filterValues}
            onChange={(values) => onIntent({ type: 'filter', values })}
          />
        )}
        <Pagination
          total={cpBundle?.total}
          page={currentPage}
          pageSize={PAGE_SIZE}
          onChange={(page) => onIntent({ type: 'page', page })}
          links={cpBundle?.link as Array<{ relation: string; url: string }>}
        />
        {cpError ? (
          <ErrorState error={cpError} />
        ) : cpLoading ? (
          <Loading />
        ) : !carePlans.length ? (
          <Empty />
        ) : (
          <div className="space-y-4">
            {carePlans.map((cp: any) => (
              <div
                key={cp.id}
                id={`record-${cp.id}`}
                className={`rounded-lg shadow-sm border overflow-hidden cursor-pointer transition-colors ${
                  expandedId === cp.id || highlightId === cp.id
                    ? 'border-blue-400 bg-blue-50'
                    : 'border-gray-200 bg-white'
                }`}
                onClick={() => onToggle(cp.id)}
              >
                <div className="px-6 py-4 flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-1">
                      <h3 className="text-base font-semibold text-gray-800">
                        {cp.title ||
                          cp.category?.[0]?.coding?.[0]?.display ||
                          'Care Plan'}
                      </h3>
                      <StatusBadge status={cp.status} />
                    </div>
                    {cp.category && cp.category.length > 0 && (
                      <div className="text-xs text-gray-600 mt-1.5 flex flex-wrap gap-2">
                        {cp.category.map((cat: any, idx: number) => (
                          <div key={idx}>
                            {cat.coding?.map((code: any, cIdx: number) => (
                              <span
                                key={cIdx}
                                className="inline-flex items-center gap-1 px-2 py-1 bg-indigo-50 border border-indigo-200 rounded-md text-indigo-700"
                              >
                                <span className="font-medium">
                                  {code.display || code.code}
                                </span>
                                {code.code && code.display && (
                                  <span className="text-indigo-600">
                                    ({code.code})
                                  </span>
                                )}
                              </span>
                            ))}
                            {cat.text && !cat.coding && (
                              <span className="inline-flex items-center px-2 py-1 bg-indigo-50 border border-indigo-200 rounded-md text-indigo-700">
                                {cat.text}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="text-sm text-gray-500 mt-2">
                      Period: {fmt(cp.period?.start)} → {fmt(cp.period?.end)}
                    </div>
                    <div className="text-sm text-gray-400 mt-1">
                      Last Updated: {fmt(cp.meta?.lastUpdated)}
                    </div>
                    {cp.description && (
                      <div className="text-xs text-gray-500 mt-2 line-clamp-2">
                        {cp.description.includes('Care Gap Identified')
                          ? '⚠️ Care Gap: Click to view details'
                          : cp.description}
                      </div>
                    )}
                  </div>
                  <ExpandToggle open={expandedId === cp.id} />
                </div>
                {expandedId === cp.id && (
                  <div className="border-t border-blue-200 px-6 py-4 bg-blue-50">
                    {cp.description && (
                      <div className="mb-5">
                        <CarePlanDisplay
                          description={cp.description}
                          category={cp.category}
                        />
                      </div>
                    )}
                    <CarePlanDetails carePlan={cp} />
                    <AiProvenancePanel resource={cp} />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        <Pagination
          total={cpBundle?.total}
          page={currentPage}
          pageSize={PAGE_SIZE}
          onChange={(page) => onIntent({ type: 'page', page })}
          links={cpBundle?.link as Array<{ relation: string; url: string }>}
        />
      </div>
    );
  
}
