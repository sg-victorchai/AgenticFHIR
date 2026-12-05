import { useEffect, useState } from 'react';
import { getDataSource } from '../../services/configuredAssetsService';
import type { ChangeSetItem } from '../../services/serviceChangeSetService';
import type { OnboardingStage } from '../../services/configuredAssetsService';

type Source = { label: string; error?: boolean };

function matches(item: ChangeSetItem, type: string, kind: string): boolean {
  if (item.action === 'DELETE' || item.type !== 'CONFORMANCE') return false;
  const content = item.proposedContent ?? item.promotedContent;
  if (!content || typeof content !== 'object' || Array.isArray(content))
    return false;
  const definition = content as Record<string, unknown>;
  if (definition.resourceType !== kind) return false;
  return kind === 'StructureDefinition'
    ? definition.type === type
    : Array.isArray(definition.base) && definition.base.includes(type);
}

function operationMatches(item: ChangeSetItem, type: string): boolean {
  if (item.type !== 'OPERATION' || item.action === 'DELETE') return false;
  const content = item.proposedContent ?? item.promotedContent;
  if (!content || typeof content !== 'object' || Array.isArray(content))
    return false;
  const operation = content as Record<string, unknown>;
  return (
    operation.resourceType === type ||
    operation.targetResourceType === type ||
    (Array.isArray(operation.resource) && operation.resource.includes(type))
  );
}

export function draftStageEvidence(items: ChangeSetItem[]) {
  const resources = items
    .filter(
      (item) => item.type === 'RESOURCE_CONFIG' && item.action !== 'DELETE',
    )
    .map((item) => item.key);
  return {
    model:
      resources.length > 0 &&
      resources.every((resource) =>
        items.some((item) => matches(item, resource, 'StructureDefinition')),
      ),
    apis:
      resources.length > 0 &&
      resources.every((resource) =>
        items.some(
          (item) =>
            matches(item, resource, 'SearchParameter') ||
            operationMatches(item, resource),
        ),
      ),
  };
}

export default function OnboardingResourceProgress({
  changeSetId,
  items,
  sessionStages,
}: {
  changeSetId: string;
  items: ChangeSetItem[];
  sessionStages?: OnboardingStage[];
}) {
  const resources = items
    .filter(
      (item) => item.type === 'RESOURCE_CONFIG' && item.action !== 'DELETE',
    )
    .map((item) => item.key);
  const resourceKey = JSON.stringify(resources);
  const modelEvidence =
    resources.length > 0 &&
    resources.every((resource) =>
      items.some((item) => matches(item, resource, 'StructureDefinition')),
    );
  const apiEvidence =
    resources.length > 0 &&
    resources.every((resource) =>
      items.some((item) => matches(item, resource, 'SearchParameter')),
    );
  const discrepancy =
    (modelEvidence &&
      sessionStages?.some(
        (stage) => stage.stage === 1 && stage.status === 'NOT_STARTED',
      )) ||
    (apiEvidence &&
      sessionStages?.some(
        (stage) => stage.stage === 2 && stage.status === 'NOT_STARTED',
      ));
  const [sources, setSources] = useState<Record<string, Source>>({});

  useEffect(() => {
    let active = true;
    setSources({});
    const names: string[] = JSON.parse(resourceKey);
    void Promise.all(
      names.map(async (name) => {
        try {
          const source = await getDataSource(name, changeSetId);
          return [
            name,
            {
              label:
                source.kind === 'INTERNAL'
                  ? 'Internal PostgreSQL'
                  : source.providerId || source.kind,
            },
          ] as const;
        } catch {
          return [name, { label: 'Unavailable', error: true }] as const;
        }
      }),
    ).then((entries) => {
      if (active) setSources(Object.fromEntries(entries));
    });
    return () => {
      active = false;
    };
  }, [changeSetId, resourceKey]);

  return (
    <section aria-label="Resource setup progress" className="space-y-2">
      <h3 className="font-semibold">Resource setup</h3>
      {discrepancy && (
        <p className="border-l-4 border-amber-500 bg-amber-50 p-2 text-sm text-amber-900">
          The linked session reports stages as not started, but draft
          definitions are present. Session progress needs review.
        </p>
      )}
      {resources.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-slate-600">
                <th className="py-2">Resource</th>
                <th>Model</th>
                <th>APIs</th>
                <th>Data source</th>
              </tr>
            </thead>
            <tbody>
              {resources.map((resource) => {
                const model = items.some((item) =>
                  matches(item, resource, 'StructureDefinition'),
                );
                const api = items.some(
                  (item) =>
                    matches(item, resource, 'SearchParameter') ||
                    operationMatches(item, resource),
                );
                return (
                  <tr key={resource} className="border-b border-slate-200">
                    <th className="py-2 font-medium">{resource}</th>
                    <td>{model ? 'Drafted' : 'Not found'}</td>
                    <td>{api ? 'Drafted' : 'Not found'}</td>
                    <td>{sources[resource]?.label || 'Loading...'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-slate-600">
          No draft resources in this onboarding set.
        </p>
      )}
    </section>
  );
}
