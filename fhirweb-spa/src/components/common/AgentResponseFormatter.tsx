import React from 'react';
import {
  AgentResponse,
  GroundingEvidence,
  ReasoningTraceStep,
  RiskFlag,
} from '../../types/agent';
import { useLazyGetResourceByIdQuery } from '../../services/fhir/client';
import { useAgentResponseResourceLink } from '../../hooks/useAgentResponseResourceLink';
import { AgentResponseContent } from './AgentResponseContent';
import { ResourceRecordDialog, type ResourceActions } from './ResourceRecordDialog';
import { ResourceSummaryDialog } from './ResourceSummaryDialog';

export { MarkdownMessageContent } from './AgentResponseMarkdown';
export { ResourceSummaryContent } from './ResourceSummaryDialog';
export type { ResourceActions } from './ResourceRecordDialog';
export { detectResponseType } from './AgentResponseContent';

interface AgentResponseFormatterProps {
  response: AgentResponse;
  compact?: boolean; // Minimal mode (hide metadata)
  resourceActions?: ResourceActions;
}

/**
 * AgentResponseFormatter
 *
 * Generically renders any agent response type:
 * - Text/markdown responses with proper formatting
 * - Structured JSON as tables or key-value pairs
 * - Metadata (confidence, sources, disclaimers, cost)
 * - Risk flags with severity indicators
 *
 * Auto-detects response structure and adapts rendering accordingly.
 * No assumptions about response format; works with any agent persona.
 */
export const AgentResponseFormatter: React.FC<AgentResponseFormatterProps> = ({
  response,
  compact = false,
  resourceActions,
}) => {
  const {
    linkedResource,
    openLinkedResource,
    closeLinkedResource,
  } = useAgentResponseResourceLink();

  return (
    <div className="space-y-3">
      {/* Main response content */}
      <div className="bg-white border border-gray-200 rounded-lg p-4">
        <AgentResponseContent
          text={response.text}
          onResourceLink={openLinkedResource}
        />
      </div>

      {linkedResource && (
        <ResourceRecordDialog
          resourceType={linkedResource.resourceType}
          resourceId={linkedResource.resourceId}
          resourceActions={resourceActions}
          onClose={closeLinkedResource}
        />
      )}

      {/* Risk flags (if any) */}
      {response.riskFlags && response.riskFlags.length > 0 && (
        <div className="space-y-2">
          {response.riskFlags.map((flag, idx) => (
            <RiskFlagRenderer key={idx} flag={flag} />
          ))}
        </div>
      )}

      {/* Metadata section (confidence, sources, cost, time) */}
      {!compact && (
        <ResponseMetadata
          confidence={response.confidence}
          sources={response.sources}
          disclaimer={response.disclaimer}
          executionTimeMs={response.executionTimeMs}
          tokensUsed={response.tokensUsed}
          costBreakdown={response.costBreakdown}
        />
      )}

      <GroundingEvidenceRenderer evidence={response.groundingEvidence || []} />

      <ReasoningTraceRenderer steps={response.reasoningTrace || []} />
    </div>
  );
};

const GroundingEvidenceRenderer: React.FC<{
  evidence: GroundingEvidence[];
}> = ({ evidence }) => {
  const [selectedResource, setSelectedResource] = React.useState<{
    resourceType: string;
    resourceId: string;
  } | null>(null);
  const [fetchResource, resourceQuery] = useLazyGetResourceByIdQuery();

  const openResource = (item: GroundingEvidence) => {
    if (!item.resourceId) return;
    const selection = {
      resourceType: item.resourceType,
      resourceId: item.resourceId,
    };
    setSelectedResource(selection);
    void fetchResource({
      resourceType: selection.resourceType,
      id: selection.resourceId,
      summary: true,
    });
  };

  return (
    <>
      <details className="rounded-lg border border-emerald-200 bg-emerald-50/60">
        <summary className="cursor-pointer px-3 py-2 text-xs font-semibold text-emerald-900">
          Grounding Evidence ({evidence.length})
        </summary>
        <div className="space-y-2 border-t border-emerald-200 px-3 py-3">
          {evidence.length === 0 && (
            <p className="text-xs text-gray-600">
              No grounding evidence was provided for this response.
            </p>
          )}
          {evidence.map((item, index) => (
            <div
              key={`${item.resourceType}-${item.resourceId || index}-${item.field}`}
              className="rounded border border-emerald-100 bg-white px-3 py-2"
            >
              <p className="text-sm font-medium text-gray-900">{item.claim}</p>
              <p className="mt-1 text-xs text-gray-600">
                {item.resourceId ? (
                  <button
                    type="button"
                    onClick={() => openResource(item)}
                    className="font-semibold text-emerald-700 underline decoration-emerald-300 underline-offset-2 hover:text-emerald-900"
                    title={`View summary of ${item.resourceType}/${item.resourceId}`}
                  >
                    {item.resourceType}/{item.resourceId}
                  </button>
                ) : (
                  item.resourceType
                )}{' '}
                · {item.field}: {item.value}
              </p>
              <p className="mt-1 text-xs text-gray-500">
                {[item.system, item.code, `Source: ${item.toolCall}`]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
          ))}
        </div>
      </details>

      {selectedResource && (
        <ResourceSummaryDialog
          resourceType={selectedResource.resourceType}
          resourceId={selectedResource.resourceId}
          resource={resourceQuery.data}
          isLoading={resourceQuery.isFetching}
          hasError={resourceQuery.isError}
          onClose={() => setSelectedResource(null)}
        />
      )}
    </>
  );
};

const ReasoningTraceRenderer: React.FC<{ steps: ReasoningTraceStep[] }> = ({
  steps,
}) => (
  <details className="rounded-lg border border-indigo-200 bg-indigo-50/60">
    <summary className="cursor-pointer px-3 py-2 text-xs font-semibold text-indigo-900">
      Reasoning Trace ({steps.length} steps)
    </summary>
    <ol className="space-y-3 border-t border-indigo-200 px-3 py-3">
      {steps.length === 0 && (
        <li className="text-xs text-gray-600">
          No reasoning trace was provided for this response.
        </li>
      )}
      {steps.map((step, index) => (
        <li key={`${step.iteration}-${index}`} className="flex gap-3">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700">
            {step.iteration + 1}
          </span>
          <div className="min-w-0">
            <p className="whitespace-pre-wrap text-sm text-gray-800">
              {step.thought}
            </p>
            {step.toolsCalled && (
              <p className="mt-1 break-words font-mono text-xs text-indigo-700">
                {step.toolsCalled}
              </p>
            )}
          </div>
        </li>
      ))}
    </ol>
  </details>
);

/**
 * Risk flag renderer
 */
const RiskFlagRenderer: React.FC<{ flag: RiskFlag }> = ({ flag }) => {
  const bgColorByServerity = {
    INFO: 'bg-blue-50 border-blue-200',
    WARNING: 'bg-amber-50 border-amber-200',
    ERROR: 'bg-red-50 border-red-200',
    CRITICAL: 'bg-red-100 border-red-400',
  };

  const textColorBySeverity = {
    INFO: 'text-blue-800',
    WARNING: 'text-amber-800',
    ERROR: 'text-red-800',
    CRITICAL: 'text-red-900',
  };

  const badgeColorBySeverity = {
    INFO: 'bg-blue-100 text-blue-800',
    WARNING: 'bg-amber-100 text-amber-800',
    ERROR: 'bg-red-100 text-red-800',
    CRITICAL: 'bg-red-200 text-red-900',
  };

  return (
    <div
      className={`border rounded px-3 py-2 text-xs ${bgColorByServerity[flag.severity]}`}
    >
      <div className="flex items-start gap-2">
        <span
          className={`px-2 py-0.5 rounded font-semibold ${badgeColorBySeverity[flag.severity]}`}
        >
          {flag.severity}
        </span>
        <div className={`flex-1 ${textColorBySeverity[flag.severity]}`}>
          <p className="font-medium">{flag.message}</p>
          {flag.remediation && (
            <p className="mt-1 opacity-90">💡 {flag.remediation}</p>
          )}
        </div>
      </div>
    </div>
  );
};

/**
 * Response metadata (confidence, sources, disclaimer, cost)
 */
const ResponseMetadata: React.FC<{
  confidence: number;
  sources: any[];
  disclaimer?: string;
  executionTimeMs?: number;
  tokensUsed?: number;
  costBreakdown?: any;
}> = ({
  confidence,
  sources,
  disclaimer,
  executionTimeMs,
  tokensUsed,
  costBreakdown,
}) => (
  <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 space-y-2">
    {/* Confidence and metrics */}
    <div className="flex flex-wrap gap-4 text-xs text-gray-600">
      <span>✓ Confidence: {(confidence * 100).toFixed(0)}%</span>
      {executionTimeMs && <span>⏱ Time: {executionTimeMs}ms</span>}
      {tokensUsed && <span>📝 Tokens: {tokensUsed}</span>}
      {costBreakdown && (
        <span>💰 Cost: ${costBreakdown.costUsd?.toFixed(4)}</span>
      )}
    </div>

    {/* Sources */}
    {sources && sources.length > 0 && (
      <details className="cursor-pointer">
        <summary className="text-xs font-medium text-gray-700 hover:text-gray-900">
          📎 Based on {sources.length} source(s)
        </summary>
        <ul className="mt-2 ml-4 space-y-1 text-xs text-gray-600">
          {sources.map((src, idx) => (
            <li key={idx}>{src.display || `${src.resourceType}/${src.id}`}</li>
          ))}
        </ul>
      </details>
    )}

    {/* Disclaimer */}
    {disclaimer && (
      <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
        ⚠️ {disclaimer}
      </p>
    )}
  </div>
);

export default AgentResponseFormatter;
