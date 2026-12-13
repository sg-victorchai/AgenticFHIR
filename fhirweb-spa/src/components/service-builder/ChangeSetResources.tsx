import type { ReactNode } from 'react';
import type { ServiceChangeSet } from '../../services/serviceChangeSetService';
import DraftAssetDetail from '../common/DraftAssetDetail';
import DataSourcePanel from '../common/DataSourcePanel';
import { humanizeResourceName, storageBindingResource } from './changeSetModel';

export default function ChangeSetResources({
  current,
  draftResourceType,
  storageResourceType,
  onSelectDraft,
  onSelectStorage,
  onReview,
  onAutomation,
  onChanged,
  businessLogicProgress,
  eventsProgress,
}: {
  current: ServiceChangeSet;
  draftResourceType: string | null;
  storageResourceType: string | null;
  onSelectDraft: (resource: string | null) => void;
  onSelectStorage: (resource: string | null) => void;
  onReview: () => void;
  onAutomation: () => void;
  onChanged: () => void;
  businessLogicProgress: ReactNode;
  eventsProgress: ReactNode;
}) {
  const readOnly =
    current.status !== 'DRAFT' || current.permissions?.canEdit !== true;
  return (
    <section aria-label="Resources and configuration" className="space-y-3">
      {storageResourceType ? (
        <section
          aria-label={`${storageResourceType} data source`}
          className="space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">
              {storageResourceType} · Data source change
            </h3>
            <button
              type="button"
              className="text-cyan-800 underline"
              onClick={() => onSelectStorage(null)}
            >
              Back to affected resources
            </button>
          </div>
          <DataSourcePanel
            resourceType={storageResourceType}
            changeSetId={current.serviceChangeSetId}
            readOnly={readOnly}
          />
        </section>
      ) : draftResourceType ? (
        <DraftAssetDetail
          asset={{
            resourceType: draftResourceType,
            status: 'DRAFT',
            serviceChangeSetId: current.serviceChangeSetId,
            authoringSource: 'portal',
            enabled: true,
            fhirVersions: ['R5'],
            businessRuleCount: 0,
            workflowName: null,
          }}
          changeSetId={current.serviceChangeSetId}
          readOnly={readOnly}
          onBack={() => onSelectDraft(null)}
          onOpenChangeSet={onReview}
          onOpenWorkflows={onAutomation}
          businessLogicProgress={businessLogicProgress}
          eventsProgress={eventsProgress}
          onConfigurationChanged={onChanged}
        />
      ) : (
        <>
          <h3 className="font-semibold">Resources in this onboarding set</h3>
          <p className="text-sm text-slate-600">
            Select a resource to review its definition, APIs, search parameters,
            rules, workflow, events, and data source.
          </p>
          <div className="divide-y divide-slate-200 border-y border-slate-200">
            {current.items
              ?.filter((item) => item.type === 'RESOURCE_CONFIG')
              .map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onSelectDraft(item.key)}
                  className="flex w-full flex-wrap items-center justify-between gap-2 py-3 text-left text-sm hover:bg-slate-50"
                >
                  <span className="font-semibold text-cyan-900">
                    {humanizeResourceName(item.key)}
                  </span>
                  <span className="text-slate-600">
                    View resource configuration
                  </span>
                </button>
              ))}
            {current.items
              ?.map(storageBindingResource)
              .filter(
                (resource): resource is string =>
                  !!resource &&
                  !current.items?.some(
                    (item) =>
                      item.type === 'RESOURCE_CONFIG' && item.key === resource,
                  ),
              )
              .filter(
                (resource, index, resources) =>
                  resources.indexOf(resource) === index,
              )
              .map((resource) => (
                <button
                  key={resource}
                  type="button"
                  onClick={() => onSelectStorage(resource)}
                  className="flex w-full flex-wrap items-center justify-between gap-2 py-3 text-left text-sm hover:bg-slate-50"
                >
                  <span className="font-semibold text-cyan-900">
                    {humanizeResourceName(resource)}
                  </span>
                  <span className="text-slate-600">
                    Existing resource · Data source change
                  </span>
                </button>
              ))}
            {!current.items?.some(
              (item) =>
                item.type === 'RESOURCE_CONFIG' ||
                !!storageBindingResource(item),
            ) && (
              <p className="py-4 text-sm text-slate-600">
                No resource configurations in this onboarding set.
              </p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
