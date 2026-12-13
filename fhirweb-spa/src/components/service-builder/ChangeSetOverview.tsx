import type { ReactNode } from 'react';
import type { OnboardingSessionSummary } from '../../services/configuredAssetsService';
import type { ServiceChangeSet } from '../../services/serviceChangeSetService';
import AiBrandIcon from '../common/AiBrandIcon';
import OnboardingResourceProgress from '../common/OnboardingResourceProgress';
import {
  humanizeResourceName,
  storageBindingResource,
  stageDefinitions,
  stageStatusLabel,
} from './changeSetModel';

export default function ChangeSetOverview({
  current,
  linkedSession,
  sessionLoadError,
  onOpenSession,
  renderImpact,
}: {
  current: ServiceChangeSet;
  linkedSession: OnboardingSessionSummary | null;
  sessionLoadError: boolean;
  onOpenSession?: (id: string) => void;
  renderImpact: (value: unknown) => ReactNode;
}) {
  const storageResources = current.items
    ?.map(storageBindingResource)
    .filter(
      (resource): resource is string =>
        !!resource &&
        !current.items?.some(
          (item) => item.type === 'RESOURCE_CONFIG' && item.key === resource,
        ),
    )
    .filter(
      (resource, index, resources) => resources.indexOf(resource) === index,
    );
  return (
    <section aria-label="Onboarding set overview" className="space-y-3">
      <section
        aria-label="AI-assisted setup"
        className="space-y-2 border-b border-slate-200 pb-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">AI-assisted setup</h3>
          {current.sessionId && linkedSession && onOpenSession && (
            <button
              type="button"
              className="inline-flex items-center gap-2 rounded border border-cyan-700 px-2 py-1 text-sm font-medium text-cyan-800 hover:bg-cyan-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-700"
              onClick={() => onOpenSession(current.sessionId!)}
            >
              <AiBrandIcon />
              <span>View/Resume Onboarding Setup</span>
            </button>
          )}
        </div>
        {!current.sessionId ? (
          <p className="text-sm text-slate-600">No linked AI setup.</p>
        ) : sessionLoadError ? (
          <p className="text-sm text-amber-800">
            Linked setup unavailable or associated with another onboarding set.
          </p>
        ) : !linkedSession ? (
          <p className="text-sm text-slate-600">Loading linked setup...</p>
        ) : (
          <div className="grid gap-2 text-sm sm:grid-cols-3">
            {[1, 2, 3].map((number) => {
              const stage = linkedSession.stages?.find(
                (item) => item.stage === number,
              );
              const phaseStatus = linkedSession.phaseStatus?.[String(number)];
              const phaseComplete =
                typeof phaseStatus === 'string' &&
                /^(complete|completed|done)$/i.test(phaseStatus.trim());
              const showPhaseCompletion =
                phaseComplete && stage?.status !== 'DONE';
              return (
                <div key={number}>
                  <span className="font-medium">
                    {stageDefinitions[number - 1].name}
                  </span>
                  <p className="text-slate-600">
                    {showPhaseCompletion
                      ? `AI phase: Complete${stage?.status ? ` · recorded stage: ${stageStatusLabel(stage.status)}` : ''}`
                      : stageStatusLabel(stage?.status)}
                    {stage?.summary ? ` · ${stage.summary}` : ''}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>
      <OnboardingResourceProgress
        changeSetId={current.serviceChangeSetId}
        items={current.items || []}
        sessionStages={linkedSession?.stages}
      />
      <section aria-label="Resources in this onboarding set">
        <h3 className="font-semibold">Resources</h3>
        <ul className="divide-y divide-slate-200 border-y border-slate-200">
          {current.items
            ?.filter((item) => item.type === 'RESOURCE_CONFIG')
            .map((item) => (
              <li
                key={item.key}
                className="flex flex-wrap justify-between gap-2 py-2 text-sm"
              >
                <span className="font-medium">
                  {humanizeResourceName(item.key)}
                </span>
                <span className="text-slate-600">Custom FHIR resource</span>
              </li>
            ))}
          {storageResources?.map((resource) => (
            <li
              key={resource}
              className="flex flex-wrap justify-between gap-2 py-2 text-sm"
            >
              <span className="font-medium">
                {humanizeResourceName(resource)}
              </span>
              <span className="text-slate-600">
                Existing resource · Data source change
              </span>
            </li>
          ))}
          {!current.items?.some(
            (item) =>
              item.type === 'RESOURCE_CONFIG' || !!storageBindingResource(item),
          ) && (
            <li className="py-2 text-sm text-slate-600">
              No custom resources in this onboarding set.
            </li>
          )}
        </ul>
      </section>
      <div>
        <h3 className="font-semibold">Promotion impact</h3>
        <p className="text-sm text-slate-600">
          These summaries describe changes that would take effect in the live
          catalog if this onboarding set is promoted.
        </p>
      </div>
      {!current.impact &&
        !current.storageImpact &&
        !current.mappingImpact &&
        !current.ddlImpact && (
          <p className="text-sm text-slate-600">
            No promotion impact summary is available yet.
          </p>
        )}
      {[
        ['Configuration impact', current.impact],
        ['Storage impact', current.storageImpact],
        ['Mapping impact', current.mappingImpact],
        ['Table impact', current.ddlImpact],
      ].map(([label, content]) =>
        content ? (
          <details key={String(label)}>
            <summary className="font-medium">{String(label)}</summary>
            <pre className="overflow-auto whitespace-pre-wrap break-words bg-slate-50 p-3 text-xs">
              {renderImpact(content)}
            </pre>
          </details>
        ) : null,
      )}
    </section>
  );
}
