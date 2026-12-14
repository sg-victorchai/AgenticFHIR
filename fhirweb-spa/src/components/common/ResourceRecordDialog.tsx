import React from 'react';
import { createPortal } from 'react-dom';
import {
  useLazyGetResourceByIdQuery,
  useUpdateResourceMutation,
} from '../../services/fhir/client';
import { getOperationOutcomeMessage } from '../../utils/fhirError';
import { FhirResourceEditor } from './FhirResourceEditor';
import { ResourceSummaryContent } from './ResourceSummaryDialog';

export interface ResourceActions {
  allowEdit?: boolean;
  // Entries may be "Type/id" or a bare id.
  editableResourceIds?: string[];
  // ISO time; records last updated at or after it are treated as changed in this session.
  editableSince?: string;
}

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

export const ResourceRecordDialog: React.FC<{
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

export default ResourceRecordDialog;
