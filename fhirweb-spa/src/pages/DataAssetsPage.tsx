import React, { useEffect, useMemo, useState } from 'react';
import ConfiguredAssetsCatalog from '../components/common/ConfiguredAssetsCatalog';
import ResourceCatalogView from '../components/common/ResourceCatalogView';
export { buildStructureTree } from '../components/common/ResourceDefinitionViews';
import {
  CapabilityResource,
  DataAssetDetails,
  getDataAssetDetails,
  getDataAssetDefinitionUrls,
  listDataAssets,
} from '../services/fhir/dataAssetsService';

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
        <ResourceCatalogView
          catalogResources={catalogResources}
          visibleResources={visibleResources}
          loading={loading}
          loadError={loadError}
          filter={filter}
          selected={selected}
          details={details}
          detailsLoading={detailsLoading}
          definitionUrls={definitionUrls}
          onFilterChange={setFilter}
          onSelectResource={setSelected}
        />
      </div>
    </main>
  );
};

export default DataAssetsPage;
