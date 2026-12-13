import { groupSearchResults,SEARCH_TYPE_LABELS,SearchResultCard } from './RecordsSearchResults';
import type { NavigateToRecord } from './RecordsSearchTypes';
import type { RecordsSearchController } from './useRecordsSearch';

export default function RecordsSearch({ controller, onNavigate }: { controller: RecordsSearchController; onNavigate: NavigateToRecord }) {
  return (<div
                  ref={controller.boxRef}
                  className="relative w-full md:w-[480px]"
                >
                  <form onSubmit={controller.submit} className="flex gap-2 w-full">
                    <div className="relative flex-1">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                        strokeWidth={1.5}
                        stroke="currentColor"
                        className="absolute left-3 top-2.5 w-4 h-4 text-gray-400 pointer-events-none"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
                        />
                      </svg>
                      <input
                        type="text"
                        placeholder='e.g. "medications for hypertension"'
                        ref={controller.inputRef}
                        value={controller.query}
                        onChange={(e) => controller.editQuery(e.target.value)}
                        onFocus={controller.revealResults}
                        className="w-full pl-9 pr-8 py-2 border border-gray-300 rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-transparent"
                        autoFocus
                      />
                      {controller.query && (
                        <button
                          type="button"
                          aria-label="Clear search"
                          onClick={() => {
                            controller.clear();
                            controller.inputRef.current?.focus();
                          }}
                          className="absolute right-3 top-2 text-gray-400 hover:text-gray-600 text-lg leading-none"
                        >
                          ×
                        </button>
                      )}
                    </div>
                    <button
                      type="submit"
                      disabled={controller.isSearching || controller.query.trim().length < 3}
                      className="px-5 py-2 bg-blue-600 text-white text-sm font-medium rounded-full hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap"
                    >
                      {controller.isSearching ? 'Searching…' : 'Search'}
                    </button>
                  </form>
                  {controller.resultsVisible && (
                    <div
                      className="absolute right-0 top-full z-40 mt-2 flex max-h-[55vh] w-[min(40rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-gray-200 bg-white text-left shadow-xl"
                      role="dialog"
                      aria-label="Search results"
                    >
                      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-gray-100 px-4 py-2.5">
                        <span className="truncate text-xs font-semibold text-gray-600">
                          {controller.isSearching
                            ? 'Searching…'
                            : controller.results
                              ? `${controller.results.totalResults} result${controller.results.totalResults !== 1 ? 's' : ''} for “${controller.results.query}”`
                              : 'Search error'}
                        </span>
                        <button
                          type="button"
                          onClick={() => controller.closeResults()}
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                          aria-label="Close search results"
                        >
                          ×
                        </button>
                      </div>
                      <div className="flex-1 overflow-y-auto px-2 py-2">
                        {controller.isSearching ? (
                          <div className="space-y-2 px-2 py-1">
                            {[0, 1, 2].map((key) => (
                              <div
                                key={key}
                                className="h-6 animate-pulse rounded bg-gray-100"
                              />
                            ))}
                          </div>
                        ) : controller.error ? (
                          <p className="mx-2 my-1 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                            {controller.error}
                          </p>
                        ) : controller.results?.results.length === 0 ? (
                          <p className="px-3 py-3 text-sm text-gray-500">
                            No matching records found.
                          </p>
                        ) : (
                          groupSearchResults(controller.results?.results ?? []).map(
                            ([resourceType, items]) => (
                              <section
                                key={resourceType}
                                className="mb-2 last:mb-0"
                              >
                                <h3 className="px-3 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wide text-indigo-600">
                                  {SEARCH_TYPE_LABELS[resourceType] ||
                                    resourceType}{' '}
                                  <span className="text-gray-400">
                                    ({items.length})
                                  </span>
                                </h3>
                                {items.map((r) => (
                                  <SearchResultCard
                                    key={`${r.resourceType}/${r.resourceId}`}
                                    result={r}
                                    onNavigate={(tab, id, subTab) => { controller.closeResults(); onNavigate(tab, id, subTab); }}
                                  />
                                ))}
                              </section>
                            ),
                          )
                        )}
                      </div>
                    </div>
                  )}
                </div>);
}
