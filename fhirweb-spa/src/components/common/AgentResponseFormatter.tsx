import React from 'react';
import { createPortal } from 'react-dom';
import {
  AgentResponse,
  GroundingEvidence,
  ReasoningTraceStep,
  ResponseType,
  RiskFlag,
} from '../../types/agent';
import {
  useLazyGetResourceByIdQuery,
  useUpdateResourceMutation,
} from '../../services/fhir/client';
import { getOperationOutcomeMessage } from '../../utils/fhirError';
import { FhirResourceEditor } from './FhirResourceEditor';
import { MarkdownMessageContent } from './AgentResponseMarkdown';
import {
  ResourceSummaryContent,
  ResourceSummaryDialog,
} from './ResourceSummaryDialog';

export { MarkdownMessageContent } from './AgentResponseMarkdown';
export { ResourceSummaryContent } from './ResourceSummaryDialog';

interface AgentResponseFormatterProps {
  response: AgentResponse;
  compact?: boolean; // Minimal mode (hide metadata)
  resourceActions?: ResourceActions;
}

export interface ResourceActions {
  allowEdit?: boolean;
  // Entries may be "Type/id" or a bare id.
  editableResourceIds?: string[];
  // ISO time; records last updated at or after it are treated as changed in this session.
  editableSince?: string;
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
  const responseType = detectResponseType(response.text);
  const [linkedResource, setLinkedResource] = React.useState<{
    resourceType: string;
    resourceId: string;
  } | null>(null);
  const openLinkedResource = React.useCallback(
    (resourceType: string, resourceId: string) =>
      setLinkedResource({ resourceType, resourceId }),
    [],
  );

  const renderResponseContent = () => {
    switch (responseType) {
      case 'json':
        return <JsonResponseRenderer text={response.text} />;

      case 'markdown':
        return (
          <MarkdownResponseRenderer
            text={response.text}
            onResourceLink={openLinkedResource}
          />
        );

      case 'table':
        return <TableResponseRenderer text={response.text} />;

      case 'error':
        return (
          <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">
            {response.text}
          </div>
        );

      case 'text':
      default:
        return <PlainTextResponseRenderer text={response.text} />;
    }
  };

  return (
    <div className="space-y-3">
      {/* Main response content */}
      <div className="bg-white border border-gray-200 rounded-lg p-4">
        {renderResponseContent()}
      </div>

      {linkedResource && (
        <ResourceRecordDialog
          resourceType={linkedResource.resourceType}
          resourceId={linkedResource.resourceId}
          resourceActions={resourceActions}
          onClose={() => setLinkedResource(null)}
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

const isEditableResource = (
  resourceType: string,
  resourceId: string,
  resource: any,
  actions?: ResourceActions,
): boolean => {
  if (!actions?.allowEdit || !resource) return false;
  const ids = actions.editableResourceIds || [];
  if (ids.includes(`${resourceType}/${resourceId}`) || ids.includes(resourceId))
    return true;
  const lastUpdated = Date.parse(resource.meta?.lastUpdated || '');
  const since = Date.parse(actions.editableSince || '');
  return (
    !Number.isNaN(lastUpdated) && !Number.isNaN(since) && lastUpdated >= since
  );
};

const ResourceRecordDialog: React.FC<{
  resourceType: string;
  resourceId: string;
  resourceActions?: ResourceActions;
  onClose: () => void;
}> = ({ resourceType, resourceId, resourceActions, onClose }) => {
  const [fetchResource, resourceQuery] = useLazyGetResourceByIdQuery();
  const [updateResource, updateState] = useUpdateResourceMutation();
  const [isEditing, setIsEditing] = React.useState(false);
  const [draft, setDraft] = React.useState<Record<string, any>>({});
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [savedMessage, setSavedMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    void fetchResource({ resourceType, id: resourceId });
  }, [fetchResource, resourceType, resourceId]);

  React.useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const resource = resourceQuery.data as any;
  const editable = isEditableResource(
    resourceType,
    resourceId,
    resource,
    resourceActions,
  );

  const startEditing = () => {
    setDraft(JSON.parse(JSON.stringify(resource)));
    setSaveError(null);
    setSavedMessage(null);
    setIsEditing(true);
  };

  const saveResource = async () => {
    setSaveError(null);
    const result = await updateResource({
      resourceType,
      id: resourceId,
      resource: draft as any,
    });
    if ('error' in result) {
      setSaveError(
        getOperationOutcomeMessage(result.error) ||
          'Unable to save this record. Please try again.',
      );
      return;
    }
    setIsEditing(false);
    setSavedMessage('Changes saved to the patient record.');
    void fetchResource({ resourceType, id: resourceId });
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/45 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="resource-record-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[calc(100dvh-1rem)] w-full max-w-2xl flex-col overflow-hidden rounded-t-xl bg-white shadow-xl sm:max-h-[85vh] sm:rounded-lg"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-gray-200 px-4 py-3 sm:px-5 sm:py-4">
          <div className="min-w-0">
            <h2
              id="resource-record-title"
              className="text-base font-semibold text-gray-900"
            >
              {resourceType}
            </h2>
            <p className="mt-1 break-all font-mono text-xs text-gray-500">
              {resourceType}/{resourceId}
            </p>
            {editable && !isEditing && (
              <span className="mt-2 inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                Created or updated in this conversation
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded text-2xl text-gray-500 hover:bg-gray-100 hover:text-gray-800 sm:h-8 sm:w-8 sm:text-xl"
            aria-label="Close record"
          >
            ×
          </button>
        </div>

        <div className="flex-1 overscroll-contain overflow-y-auto px-4 py-3 sm:px-5 sm:py-4">
          {savedMessage && (
            <p className="mb-3 rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              {savedMessage}
            </p>
          )}
          {saveError && (
            <p className="mb-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {saveError}
            </p>
          )}
          {resourceQuery.isFetching && !resource ? (
            <p className="text-sm text-gray-600">Loading record…</p>
          ) : resourceQuery.isError ? (
            <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {getOperationOutcomeMessage(resourceQuery.error) ||
                'Unable to load this record.'}
            </p>
          ) : isEditing ? (
            <FhirResourceEditor resource={draft} onChange={setDraft} />
          ) : resource ? (
            <ResourceSummaryContent resource={resource} />
          ) : null}
        </div>

        <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-gray-200 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {editable &&
            (isEditing ? (
              <>
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="rounded-md border border-gray-300 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                >
                  Cancel edit
                </button>
                <button
                  type="button"
                  onClick={() => void saveResource()}
                  disabled={updateState.isLoading}
                  className="rounded-md bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                >
                  {updateState.isLoading ? 'Saving…' : 'Save'}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={startEditing}
                className="rounded-md bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700"
              >
                Edit
              </button>
            ))}
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body,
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
 * Detect response type by analyzing content structure
 */
function detectResponseType(text: string): ResponseType {
  if (!text) return 'text';

  const trimmed = text.trim();

  // Detect JSON
  if (
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'))
  ) {
    try {
      JSON.parse(trimmed);
      return 'json';
    } catch {
      // Not valid JSON
    }
  }

  // Detect markdown (headers, bold/italic, lists)
  if (/^#+\s|__|\*\*|\*|^\-\s|^\d+\./m.test(trimmed)) {
    return 'markdown';
  }

  // Detect table-like content (pipes, dashes)
  if (/^\|.*\|$/m.test(trimmed)) {
    return 'table';
  }

  // Detect error patterns
  if (/^(error|error:|failed|exception)/i.test(trimmed)) {
    return 'error';
  }

  return 'text';
}

/**
 * Plain text renderer
 */
const PlainTextResponseRenderer: React.FC<{ text: string }> = ({ text }) => (
  <p className="text-sm text-gray-800 whitespace-pre-wrap leading-relaxed">
    {text}
  </p>
);

/**
 * JSON renderer - detects structure and renders as table, key-value pairs, or formatted JSON
 */
const JsonResponseRenderer: React.FC<{ text: string }> = ({ text }) => {
  try {
    const data = JSON.parse(text);

    // Array of objects → render as table
    if (Array.isArray(data) && data.length > 0 && typeof data[0] === 'object') {
      return <JsonTableRenderer data={data} />;
    }

    // Object → render as key-value pairs
    if (typeof data === 'object' && !Array.isArray(data)) {
      return <JsonObjectRenderer data={data} />;
    }

    // Fallback: render as formatted JSON
    return (
      <pre className="text-xs bg-gray-50 border border-gray-200 rounded p-2 overflow-auto">
        {JSON.stringify(data, null, 2)}
      </pre>
    );
  } catch {
    // If parsing fails, treat as text
    return <PlainTextResponseRenderer text={text} />;
  }
};

/**
 * JSON table renderer
 */
const JsonTableRenderer: React.FC<{ data: any[] }> = ({ data }) => {
  if (!data.length) return <p className="text-xs text-gray-500">Empty data</p>;

  const columns = Object.keys(data[0]);

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-xs border border-gray-200">
        <thead className="bg-gray-100 border-b border-gray-200">
          <tr>
            {columns.map((col) => (
              <th
                key={col}
                className="px-3 py-2 text-left font-medium text-gray-700"
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row, rowIdx) => (
            <tr
              key={rowIdx}
              className={rowIdx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}
            >
              {columns.map((col) => (
                <td
                  key={`${rowIdx}-${col}`}
                  className="px-3 py-2 text-gray-700"
                >
                  {String(row[col] ?? '—')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

/**
 * JSON object renderer - displays as key-value pairs
 */
const JsonObjectRenderer: React.FC<{ data: Record<string, any> }> = ({
  data,
}) => (
  <div className="space-y-2">
    {Object.entries(data).map(([key, value]) => (
      <div key={key} className="flex gap-2">
        <span className="font-medium text-gray-700 min-w-[130px]">{key}:</span>
        <span className="text-gray-800">
          {typeof value === 'object'
            ? JSON.stringify(value)
            : String(value ?? '—')}
        </span>
      </div>
    ))}
  </div>
);

const MarkdownResponseRenderer: React.FC<{
  text: string;
  onResourceLink: (resourceType: string, resourceId: string) => void;
}> = ({ text, onResourceLink }) => (
  <div className="prose prose-sm max-w-none">
    <MarkdownMessageContent text={text} onResourceLink={onResourceLink} />
  </div>
);

/**
 * Table renderer for table-formatted content
 */
const TableResponseRenderer: React.FC<{ text: string }> = ({ text }) => (
  <div className="overflow-x-auto">
    <pre className="text-xs bg-gray-50 border border-gray-200 rounded p-2">
      {text}
    </pre>
  </div>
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
