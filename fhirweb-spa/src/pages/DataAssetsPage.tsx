import React, { useEffect, useMemo, useState } from 'react';
import ConfiguredAssetsCatalog from '../components/common/ConfiguredAssetsCatalog';
import ExpandableIntro from '../components/common/ExpandableIntro';
import {
  buildStructureTree,
  SearchParametersTable,
  StructureDefinitionTable,
} from '../components/common/ResourceDefinitionViews';
export { buildStructureTree } from '../components/common/ResourceDefinitionViews';
import {
  CapabilityResource,
  DataAssetDetails,
  OperationDefinitionParameter,
  getDataAssetDetails,
  getDataAssetDefinitionUrls,
  listDataAssets,
} from '../services/fhir/dataAssetsService';

const interactionLabel = (code: string) =>
  code.replace(/-/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

const profileOrigin = (url: string) =>
  url.startsWith('http://fhir4java.org') ? 'custom' : 'fhir';

const parameterRows = (
  parameters: OperationDefinitionParameter[] | undefined,
  use: string,
): OperationDefinitionParameter[] =>
  (parameters ?? []).filter((parameter) => parameter.use === use);

const ParameterList: React.FC<{
  parameters: OperationDefinitionParameter[];
}> = ({ parameters }) =>
  parameters.length ? (
    <ul className="space-y-1">
      {parameters.map((parameter, index) => (
        <li key={`${parameter.name}-${index}`} className="break-words">
          <span className="font-medium">{parameter.name}</span>
          <span className="text-slate-500">
            {' '}
            ({parameter.type || 'unspecified'}, {parameter.min ?? 0}..
            {parameter.max || '1'})
          </span>
          {parameter.documentation && (
            <span className="block text-slate-500">
              {parameter.documentation}
            </span>
          )}
          {parameter.part && (
            <div className="ml-3 mt-1 border-l border-slate-200 pl-2">
              <ParameterList parameters={parameter.part} />
            </div>
          )}
        </li>
      ))}
    </ul>
  ) : (
    <span className="text-slate-400">None</span>
  );

const DataAssetsPage: React.FC = () => {
  const [tab, setTab] = useState<'resources' | 'configured'>('resources');
  const [returnToAsset, setReturnToAsset] = useState<string | null>(null);
  const [resources, setResources] = useState<CapabilityResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState<CapabilityResource | null>(null);
  const [details, setDetails] = useState<DataAssetDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [definitionUrls, setDefinitionUrls] = useState<Record<
    string,
    string | undefined
  > | null>(null);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'Service Marketplace | AgentiFHIR Platform';
    return () => {
      document.title = previousTitle;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void listDataAssets().then(
      (items) => {
        if (!active) return;
        setResources(items);
        setLoadError(null);
        setLoading(false);
      },
      (error: unknown) => {
        if (!active) return;
        setLoadError(
          error instanceof Error
            ? error.message
            : 'Unable to load FHIR service assets.',
        );
        setLoading(false);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selected) {
      setDetails(null);
      return;
    }
    let active = true;
    setDetails(null);
    setDetailsLoading(true);
    void getDataAssetDetails(selected).then(
      (result) => {
        if (!active) return;
        setDetails(result);
        setDetailsLoading(false);
      },
      () => {
        if (!active) return;
        setDetailsLoading(false);
      },
    );
    return () => {
      active = false;
    };
  }, [selected]);

  const catalogResources = useMemo(
    () =>
      resources.filter(
        (resource) =>
          ![
            'StructureDefinition',
            'SearchParameter',
            'OperationDefinition',
          ].includes(resource.type),
      ),
    [resources],
  );
  useEffect(() => {
    let active = true;
    if (!catalogResources.length) return;
    setDefinitionUrls(null);
    void getDataAssetDefinitionUrls(
      catalogResources.map((resource) => resource.type),
    )
      .then((urls) => {
        if (active) setDefinitionUrls(urls);
      })
      .catch(() => {
        if (active) setDefinitionUrls({});
      });
    return () => {
      active = false;
    };
  }, [catalogResources]);
  const visibleResources = useMemo(() => {
    const value = filter.trim().toLowerCase();
    if (!value) return catalogResources;
    return catalogResources.filter((resource) =>
      `${resource.type} ${resource.supportedProfile?.join(' ') ?? ''}`
        .toLowerCase()
        .includes(value),
    );
  }, [catalogResources, filter]);

  const structureTree = useMemo(
    () =>
      selected
        ? buildStructureTree(details?.structureDefinition, selected.type)
        : null,
    [details?.structureDefinition, selected],
  );
  const selectedProfile = selected
    ? details?.structureDefinition?.url || definitionUrls?.[selected.type] || ''
    : '';
  const selectedProfileOrigin = profileOrigin(selectedProfile);

  return (
    <main className="mx-auto max-w-[1440px] px-4 py-4 sm:px-7 sm:py-5">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-cyan-700">
            Service Marketplace
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Resource Catalogue and Service Builder
          </h1>
        </div>
        {selected && tab === 'resources' && (
          <button
            type="button"
            onClick={() => setSelected(null)}
            className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <span aria-hidden="true">←</span>
            Back to Service Assets
          </button>
        )}
      </div>

      <div
        role="tablist"
        aria-label="Service asset views"
        className="mb-3 flex gap-5 border-b border-slate-200"
      >
        {[
          ['resources', 'Resource Catalog'],
          ['configured', 'Service Assets'],
        ].map(([key, label]) => (
          <button
            key={key}
            id={`asset-tab-${key}`}
            type="button"
            role="tab"
            aria-selected={tab === key}
            aria-controls={`asset-panel-${key}`}
            tabIndex={tab === key ? 0 : -1}
            onKeyDown={(event) => {
              if (
                !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)
              )
                return;
              event.preventDefault();
              const next =
                event.key === 'Home'
                  ? 'resources'
                  : event.key === 'End'
                    ? 'configured'
                    : tab === 'resources'
                      ? 'configured'
                      : 'resources';
              setTab(next);
              document.getElementById(`asset-tab-${next}`)?.focus();
            }}
            onClick={() => setTab(key as 'resources' | 'configured')}
            className={`border-b-2 px-1 py-3 text-sm font-medium ${tab === key ? 'border-cyan-600 text-cyan-800' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {(tab === 'configured' || returnToAsset !== null) && (
        <div
          role="tabpanel"
          id="asset-panel-configured"
          aria-labelledby="asset-tab-configured"
          hidden={tab !== 'configured'}
        >
          <ConfiguredAssetsCatalog
            onViewResource={(resourceType) => {
              setReturnToAsset(resourceType);
              setSelected(
                resources.find((resource) => resource.type === resourceType) ||
                  null,
              );
              setTab('resources');
              setFilter(resourceType);
            }}
          />
        </div>
      )}
      <div
        role="tabpanel"
        id="asset-panel-resources"
        aria-labelledby="asset-tab-resources"
        hidden={tab !== 'resources'}
      >
        {returnToAsset && (
          <button
            type="button"
            onClick={() => setTab('configured')}
            className="mb-4 rounded-md border border-cyan-300 bg-cyan-50 px-3 py-2 text-sm font-semibold text-cyan-800 hover:bg-cyan-100 focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:ring-offset-2"
          >
            Back to {returnToAsset} Service Assets
          </button>
        )}
        {!selected && (
          <>
            <ExpandableIntro>
              The Resource Catalogue gives your organization a clear, current
              view of its data capabilities. Explore each resource’s data model,
              search parameters, and operation definitions in one place—ready to
              use without relying on separate, manually maintained
              documentation. As your Service Assets are defined, their
              specifications become a shared enterprise knowledge base that
              helps teams and AI agents understand, discover, and confidently
              build on the data your organization depends on.
            </ExpandableIntro>
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
              <label className="min-w-0 flex-1">
                <span className="sr-only">Filter service assets</span>
                <input
                  value={filter}
                  onChange={(event) => setFilter(event.target.value)}
                  placeholder="Filter resources by name or profile..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-100"
                />
              </label>
              <span className="text-xs text-slate-500">
                {catalogResources.length} available resource types
              </span>
            </div>

            {loading && (
              <p
                className="py-12 text-center text-sm text-slate-500"
                role="status"
              >
                Loading FHIR resources...
              </p>
            )}
            {loadError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
              >
                Unable to load service assets: {loadError}
              </div>
            )}
            {!loading && !loadError && (
              <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {visibleResources.map((resource) => (
                  <button
                    key={resource.type}
                    type="button"
                    onClick={() => setSelected(resource)}
                    className="group min-w-0 rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition-colors hover:border-cyan-300 hover:bg-cyan-50/30 focus:outline-none focus:ring-2 focus:ring-cyan-300"
                    aria-label={`View ${resource.type} resource details`}
                  >
                    <div className="flex min-w-0 items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="break-words text-base font-semibold text-slate-900 group-hover:text-cyan-800">
                          {resource.type}
                        </h2>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          {!definitionUrls ? (
                            <span className="text-xs text-slate-500">
                              Checking definition...
                            </span>
                          ) : !definitionUrls[resource.type] ? (
                            <span className="text-xs text-slate-500">
                              Definition unavailable
                            </span>
                          ) : profileOrigin(definitionUrls[resource.type]!) ===
                            'fhir' ? (
                            <img
                              src="https://hl7.org/fhir/assets/images/fhir-logo.png"
                              alt="HL7 FHIR"
                              title="HL7 FHIR"
                              className="h-6 w-auto max-w-24 object-contain object-left"
                            />
                          ) : (
                            <span className="rounded bg-violet-50 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-violet-700">
                              Custom
                            </span>
                          )}
                          {definitionUrls?.[resource.type] && (
                            <span className="break-all font-mono text-[10px] text-slate-400">
                              {definitionUrls[resource.type]}
                            </span>
                          )}
                        </div>
                      </div>
                      <span
                        className="shrink-0 text-slate-400"
                        aria-hidden="true"
                      >
                        →
                      </span>
                    </div>
                    <div className="mt-3">
                      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        Supported Interactions
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {(resource.interaction ?? []).map((interaction) => (
                          <span
                            key={interaction.code}
                            className="rounded bg-slate-100 px-2 py-1 text-[10px] font-medium text-slate-600"
                          >
                            {interactionLabel(interaction.code)}
                          </span>
                        ))}
                        {!resource.interaction?.length && (
                          <span className="text-xs text-slate-400">
                            None declared
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                ))}
                {visibleResources.length === 0 && (
                  <p className="col-span-full rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                    No resource types match this filter.
                  </p>
                )}
              </div>
            )}
          </>
        )}

        {selected && (
          <div className="space-y-5">
            <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
              <div className="mb-4 border-b border-slate-100 pb-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-cyan-700">
                      Structure definition
                    </p>
                    <h2 className="mt-1 break-words text-xl font-semibold text-slate-900">
                      {selected.type}
                    </h2>
                    {selectedProfile && (
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        {selectedProfileOrigin === 'fhir' ? (
                          <a
                            href="https://hl7.org/fhir/index.html"
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center"
                          >
                            <img
                              src="https://hl7.org/fhir/assets/images/fhir-logo.png"
                              alt="HL7 FHIR"
                              className="h-6 w-auto max-w-24 object-contain object-left"
                            />
                          </a>
                        ) : (
                          <span className="rounded bg-violet-50 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-violet-700">
                            Custom
                          </span>
                        )}
                        <p className="break-all font-mono text-xs text-slate-500">
                          {details?.structureDefinition?.url || selectedProfile}
                        </p>
                      </div>
                    )}
                  </div>
                  {details?.structureDefinition && (
                    <span className="rounded bg-slate-100 px-2 py-1 text-[10px] font-medium uppercase text-slate-600">
                      {details.structureDefinition.kind || 'resource'}
                      {details.structureDefinition.derivation
                        ? ` · ${details.structureDefinition.derivation}`
                        : ''}
                    </span>
                  )}
                </div>
              </div>
              {detailsLoading && (
                <p className="py-8 text-sm text-slate-500" role="status">
                  Loading resource definition and operations...
                </p>
              )}
              {!detailsLoading && details?.structureDefinitionError && (
                <p role="status" className="text-sm text-amber-800">
                  StructureDefinition unavailable:{' '}
                  {details.structureDefinitionError}
                </p>
              )}
              {!detailsLoading &&
                structureTree &&
                (structureTree.children.length || structureTree.element ? (
                  <StructureDefinitionTable tree={structureTree} />
                ) : (
                  <p className="text-sm text-slate-500">
                    No snapshot elements are available for this resource.
                  </p>
                ))}
            </section>

            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-100 px-4 py-3 sm:px-5">
                <h2 className="text-base font-semibold text-slate-900">
                  Search Parameters
                </h2>
              </div>
              <SearchParametersTable parameters={selected.searchParam ?? []} />
            </section>

            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-100 px-4 py-3 sm:px-5">
                <h2 className="text-base font-semibold text-slate-900">
                  Operations
                </h2>
              </div>
              {detailsLoading ? (
                <p className="px-4 py-5 text-sm text-slate-500" role="status">
                  Loading operation definitions...
                </p>
              ) : details?.operations.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-2 font-semibold">Operation</th>
                        <th className="px-4 py-2 font-semibold">
                          Input parameters
                        </th>
                        <th className="px-4 py-2 font-semibold">
                          Output parameters
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 align-top">
                      {details.operations.map((operation, index) => (
                        <tr key={`${operation.capability.name}-${index}`}>
                          <td className="px-4 py-3">
                            <p className="font-mono text-xs font-semibold text-slate-800">
                              {operation.capability.name}
                            </p>
                            <p className="mt-1 break-all font-mono text-[10px] text-slate-400">
                              {operation.capability.definition ||
                                'OperationDefinition'}
                            </p>
                            {operation.error && (
                              <p className="mt-1 text-xs text-amber-700">
                                Definition unavailable: {operation.error}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <ParameterList
                              parameters={parameterRows(
                                operation.definition?.parameter,
                                'in',
                              )}
                            />
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <ParameterList
                              parameters={parameterRows(
                                operation.definition?.parameter,
                                'out',
                              )}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="px-4 py-5 text-sm text-slate-500">
                  No operations are declared for this resource.
                </p>
              )}
            </section>
          </div>
        )}
      </div>
    </main>
  );
};

export default DataAssetsPage;
