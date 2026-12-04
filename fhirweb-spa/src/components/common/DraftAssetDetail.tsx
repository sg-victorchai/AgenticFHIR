import { ReactNode, useEffect, useState } from 'react';
import {
  AssetBusinessRule,
  ConfiguredAsset,
  getAssetBusinessRules,
} from '../../services/configuredAssetsService';
import {
  ChangeSetItem,
  getServiceChangeSet,
} from '../../services/serviceChangeSetService';
import BusinessRuleManager from './BusinessRuleManager';
import DataSourcePanel from './DataSourcePanel';
import EventTriggerManager from './EventTriggerManager';
import DraftWorkflowPanel from './DraftWorkflowPanel';
import {
  buildStructureTree,
  SearchParametersTable,
  StructureDefinitionTable,
} from './ResourceDefinitionViews';
import { StructureDefinitionData } from '../../services/fhir/dataAssetsService';

export default function DraftAssetDetail({
  asset,
  changeSetId,
  readOnly = false,
  onBack,
  onOpenChangeSet,
  businessLogicProgress,
  eventsProgress,
  onConfigurationChanged,
  onOpenWorkflows,
}: {
  asset: ConfiguredAsset;
  changeSetId: string;
  readOnly?: boolean;
  onBack: () => void;
  onOpenChangeSet: () => void;
  businessLogicProgress?: ReactNode;
  eventsProgress?: ReactNode;
  onConfigurationChanged?: () => void;
  onOpenWorkflows?: () => void;
}) {
  const [tab, setTab] = useState<
    | 'definition'
    | 'apis'
    | 'search'
    | 'rules'
    | 'events'
    | 'source'
    | 'workflow'
  >('definition');
  const [rules, setRules] = useState<AssetBusinessRule[]>([]);
  const [error, setError] = useState('');
  const [rulesLoading, setRulesLoading] = useState(true);
  const [definitionError, setDefinitionError] = useState('');
  const [changeSetItems, setChangeSetItems] = useState<ChangeSetItem[]>([]);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setDefinitionError('');
    void getServiceChangeSet(changeSetId).then(
      (result) => {
        if (active) setChangeSetItems(result.data.items || []);
      },
      (failure: unknown) => {
        if (active)
          setDefinitionError(
            failure instanceof Error
              ? failure.message
              : 'Unable to load draft resource definitions.',
          );
      },
    );
    return () => {
      active = false;
    };
  }, [changeSetId]);

  useEffect(() => {
    let active = true;
    setError('');
    setRulesLoading(true);
    void getAssetBusinessRules(asset.resourceType, changeSetId).then(
      (result) => {
        if (active) {
          setRules(result);
          setRulesLoading(false);
        }
      },
      (failure: unknown) => {
        if (active) {
          setError(
            failure instanceof Error
              ? failure.message
              : 'Unable to load rules.',
          );
          setRulesLoading(false);
        }
      },
    );
    return () => {
      active = false;
    };
  }, [asset.resourceType, changeSetId, revision]);

  const resourceConfiguration = changeSetItems.find(
    (item) =>
      item.type === 'RESOURCE_CONFIG' && item.key === asset.resourceType,
  );
  const resourceDefinition = changeSetItems.find(
    (item) =>
      item.type === 'CONFORMANCE' &&
      item.key.includes(`/StructureDefinition/${asset.resourceType}`),
  );
  const draftSearchParameters = changeSetItems.filter(
    (item) =>
      item.type === 'CONFORMANCE' &&
      item.key.includes('/SearchParameter/') &&
      item.key.includes(asset.resourceType),
  );
  const draftOperations = changeSetItems.filter(
    (item) =>
      item.type === 'OPERATION' &&
      (item.key.includes(asset.resourceType) ||
        JSON.stringify(
          item.proposedContent ?? item.promotedContent ?? {},
        ).includes(asset.resourceType)),
  );
  const contentFor = (item: ChangeSetItem) =>
    item.proposedContent ?? item.promotedContent ?? item.previousContent;
  const resourceConfigContent = resourceConfiguration
    ? contentFor(resourceConfiguration)
    : null;
  const configRecord =
    resourceConfigContent && typeof resourceConfigContent === 'object'
      ? (resourceConfigContent as Record<string, unknown>)
      : {};
  const interactions =
    configRecord.interactions && typeof configRecord.interactions === 'object'
      ? (configRecord.interactions as Record<string, unknown>)
      : {};
  const operations =
    configRecord.operations && typeof configRecord.operations === 'object'
      ? (configRecord.operations as Record<string, unknown>)
      : {};
  const definitionContent = resourceDefinition
    ? contentFor(resourceDefinition)
    : undefined;
  const structureDefinition =
    definitionContent && typeof definitionContent === 'object'
      ? (definitionContent as StructureDefinitionData)
      : undefined;
  const structureTree = buildStructureTree(
    structureDefinition,
    asset.resourceType,
  );
  const searchParameters = draftSearchParameters.map((item) => {
    const content = contentFor(item);
    const parameter =
      content && typeof content === 'object'
        ? (content as Record<string, unknown>)
        : {};
    return {
      name:
        (typeof parameter.code === 'string' && parameter.code) ||
        item.key.split('/').pop() ||
        item.key,
      type: typeof parameter.type === 'string' ? parameter.type : undefined,
      documentation:
        [
          typeof parameter.description === 'string'
            ? parameter.description
            : undefined,
          typeof parameter.expression === 'string'
            ? `Expression: ${parameter.expression}`
            : undefined,
        ]
          .filter(Boolean)
          .join(' · ') || undefined,
    };
  });

  const DraftItemList = ({
    items,
    emptyMessage,
  }: {
    items: ChangeSetItem[];
    emptyMessage: string;
  }) =>
    items.length ? (
      <div className="divide-y divide-slate-200 border-y border-slate-200">
        {items.map((item) => (
          <details key={`${item.type}:${item.key}`} className="py-3">
            <summary className="cursor-pointer text-sm font-medium">
              {item.key}
            </summary>
            <pre className="mt-2 overflow-auto whitespace-pre-wrap break-words bg-slate-50 p-3 text-xs">
              {JSON.stringify(contentFor(item), null, 2) ||
                'No saved definition content.'}
            </pre>
          </details>
        ))}
      </div>
    ) : (
      <p className="text-sm text-slate-600">{emptyMessage}</p>
    );

  return (
    <section>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <h2 className="text-xl font-semibold">{asset.resourceType}</h2>
          <p className="text-sm text-amber-800">
            Proposed configuration · not live until promotion
            {readOnly ? ' · read only' : ''}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            className="rounded border border-cyan-700 px-3 py-2 text-sm text-cyan-800"
            onClick={onOpenChangeSet}
          >
            Open onboarding set
          </button>
          <button
            type="button"
            className="rounded border border-slate-300 px-3 py-2 text-sm"
            onClick={onBack}
          >
            Back to assets
          </button>
        </div>
      </header>
      <nav
        aria-label="Draft asset configuration"
        className="mb-4 flex flex-wrap gap-4 border-b border-slate-200"
      >
        {(
          [
            ['definition', 'Resource Definition'],
            ['apis', 'Interactions & Operations'],
            ['search', 'Search Parameters'],
            ['rules', 'Business Rules'],
            ['workflow', 'Workflow'],
            ['events', 'Events'],
            ['source', 'Data Source'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            aria-current={tab === key ? 'page' : undefined}
            className={`border-b-2 px-1 py-2 text-sm ${tab === key ? 'border-cyan-700 font-semibold text-cyan-800' : 'border-transparent text-slate-600'}`}
          >
            {label}
          </button>
        ))}
      </nav>
      {error && (
        <p role="alert" className="mb-3 text-sm text-rose-700">
          {error}
        </p>
      )}
      {definitionError && (
        <p role="alert" className="mb-3 text-sm text-rose-700">
          {definitionError}
        </p>
      )}
      {tab === 'definition' && (
        <section aria-label="Draft resource definition" className="space-y-5">
          <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="mb-4 border-b border-slate-100 pb-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-cyan-700">
                    Structure definition · draft
                  </p>
                  <h3 className="mt-1 break-words text-xl font-semibold text-slate-900">
                    {structureDefinition?.title || asset.resourceType}
                  </h3>
                  {(structureDefinition?.url || resourceDefinition?.key) && (
                    <p className="mt-1 break-all font-mono text-xs text-slate-500">
                      {structureDefinition?.url || resourceDefinition?.key}
                    </p>
                  )}
                </div>
                {structureDefinition && (
                  <span className="rounded bg-slate-100 px-2 py-1 text-[10px] font-medium uppercase text-slate-600">
                    {structureDefinition.kind || 'resource'}
                    {structureDefinition.derivation
                      ? ` · ${structureDefinition.derivation}`
                      : ''}
                  </span>
                )}
              </div>
              <p className="mt-3 text-sm text-slate-600">
                Draft definition from this onboarding set; it is not live yet.
              </p>
            </div>
            {definitionError && (
              <p role="alert" className="text-sm text-rose-700">
                {definitionError}
              </p>
            )}
            {resourceDefinition &&
              (structureTree.children.length || structureTree.element ? (
                <StructureDefinitionTable tree={structureTree} />
              ) : (
                <p className="text-sm text-slate-500">
                  No snapshot elements are available for this resource.
                </p>
              ))}
            {!resourceDefinition && !definitionError && (
              <p className="text-sm text-slate-500">
                No StructureDefinition is present in this onboarding set.
              </p>
            )}
          </section>
        </section>
      )}
      {tab === 'apis' && (
        <section
          aria-label="Draft interactions and operations"
          className="space-y-4"
        >
          <div>
            <h3 className="mb-2 font-semibold">Interactions</h3>
            {Object.keys(interactions).length ? (
              <ul className="flex flex-wrap gap-2">
                {Object.entries(interactions).map(([name, enabled]) => (
                  <li
                    key={name}
                    className={`rounded px-2 py-1 text-xs ${enabled === true ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-500'}`}
                  >
                    {name.toUpperCase()} ·{' '}
                    {enabled === true ? 'Enabled' : 'Disabled'}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-600">
                No interaction configuration is available in this onboarding
                set.
              </p>
            )}
          </div>
          <div>
            <h3 className="mb-2 font-semibold">Extended operations</h3>
            {Object.keys(operations).length > 0 && (
              <ul className="mb-3 flex flex-wrap gap-2">
                {Object.entries(operations).map(([name, enabled]) => (
                  <li
                    key={name}
                    className={`rounded px-2 py-1 text-xs ${enabled === true ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-500'}`}
                  >
                    ${name} · {enabled === true ? 'Enabled' : 'Disabled'}
                  </li>
                ))}
              </ul>
            )}
            <DraftItemList
              items={draftOperations}
              emptyMessage={
                Object.keys(operations).length
                  ? 'No OperationDefinition details are included in this onboarding set.'
                  : 'No extended operations are configured for this resource.'
              }
            />
          </div>
        </section>
      )}
      {tab === 'search' && (
        <section
          aria-label="Draft search parameters"
          className="overflow-hidden rounded-xl border border-slate-200 bg-white"
        >
          <div className="border-b border-slate-100 px-4 py-3 sm:px-5">
            <h3 className="text-base font-semibold text-slate-900">
              Search Parameters · Draft
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              Definitions saved in this onboarding set; not live until
              promotion.
            </p>
          </div>
          {draftSearchParameters.length ? (
            <SearchParametersTable parameters={searchParameters} />
          ) : (
            <p className="px-4 py-5 text-sm text-slate-500">
              No search parameters are defined for this resource in the
              onboarding set.
            </p>
          )}
        </section>
      )}
      {(tab === 'rules' || tab === 'workflow') && businessLogicProgress}
      {tab === 'events' && eventsProgress}
      {tab === 'rules' && (
        <BusinessRuleManager
          resourceType={asset.resourceType}
          rules={rules}
          changeSetId={changeSetId}
          canManage={!readOnly}
          onChanged={() => {
            setRevision((value) => value + 1);
            onConfigurationChanged?.();
          }}
        />
      )}
      {tab === 'events' && (
        <EventTriggerManager
          resourceType={asset.resourceType}
          changeSetId={changeSetId}
          canManage={!readOnly}
          onChanged={() => {
            setRevision((value) => value + 1);
            onConfigurationChanged?.();
          }}
        />
      )}
      {tab === 'workflow' && (
        <DraftWorkflowPanel
          resourceType={asset.resourceType}
          changeSetId={changeSetId}
          onChanged={() => {
            setRevision((value) => value + 1);
            onConfigurationChanged?.();
          }}
          onOpenRules={() => setTab('rules')}
          onOpenWorkflows={onOpenWorkflows}
          rules={rules}
          rulesError={error}
          rulesLoading={rulesLoading}
          canManage={!readOnly}
        />
      )}
      {tab === 'source' && (
        <DataSourcePanel
          resourceType={asset.resourceType}
          changeSetId={changeSetId}
          readOnly={readOnly}
        />
      )}
    </section>
  );
}
