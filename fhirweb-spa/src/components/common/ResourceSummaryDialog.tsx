import React from 'react';
import { createPortal } from 'react-dom';
import {
  formatFieldLabel,
  formatHumanValue,
} from './agentResponseFormatterModel';

const SummaryRow: React.FC<{ label: string; value: unknown }> = ({
  label,
  value,
}) => {
  const displayValue = formatHumanValue(value);
  if (!displayValue || displayValue === '—') return null;
  return (
    <div className="grid gap-1 border-b border-gray-100 py-3 last:border-b-0 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-4">
      <dt className="text-xs font-semibold text-gray-500">{label}</dt>
      <dd className="min-w-0 break-words text-sm text-gray-800">
        {displayValue}
      </dd>
    </div>
  );
};

const FriendlyResourceAttributes: React.FC<{ resource: any }> = ({
  resource,
}) => {
  const renderValue = (
    value: any,
    label: string,
    path: string,
  ): React.ReactNode => {
    if (value === null || value === undefined || value === '') return null;
    if (typeof value !== 'object') {
      return (
        <div
          key={path}
          className="grid gap-1 border-b border-gray-100 py-3 last:border-b-0 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-4"
        >
          <dt className="text-xs font-semibold text-gray-500">{label}</dt>
          <dd className="min-w-0 break-words text-sm text-gray-800">
            {String(value)}
          </dd>
        </div>
      );
    }

    if (Array.isArray(value)) {
      return (
        <div
          key={path}
          className="border-b border-gray-100 py-3 last:border-b-0"
        >
          <dt className="text-xs font-semibold text-gray-500">{label}</dt>
          <dd className="mt-2 space-y-2">
            {value.length === 0 ? (
              <p className="text-sm text-gray-500">No entries</p>
            ) : (
              value.map((item, index) =>
                renderValue(item, `${label} ${index + 1}`, `${path}.${index}`),
              )
            )}
          </dd>
        </div>
      );
    }

    if ('coding' in value) {
      return (
        <div
          key={path}
          className="border-b border-gray-100 py-3 last:border-b-0"
        >
          <dt className="text-xs font-semibold text-gray-500">{label}</dt>
          <dd className="mt-2 space-y-2">
            {value.coding?.map((coding: any, index: number) => (
              <React.Fragment key={`${path}.coding.${index}`}>
                <SummaryRow label="Code" value={coding.code} />
                <SummaryRow label="System" value={coding.system} />
                <SummaryRow label="Display" value={coding.display} />
              </React.Fragment>
            ))}
            <SummaryRow label="Text" value={value.text} />
            {Object.entries(value)
              .filter(([field]) => !['coding', 'text'].includes(field))
              .map(([field, nestedValue]) =>
                renderValue(
                  nestedValue,
                  formatFieldLabel(field),
                  `${path}.${field}`,
                ),
              )}
          </dd>
        </div>
      );
    }

    return (
      <div key={path} className="border-b border-gray-100 py-3 last:border-b-0">
        <dt className="text-xs font-semibold text-gray-500">{label}</dt>
        <dd className="mt-2 rounded-md bg-gray-50 px-3">
          {Object.entries(value).map(([field, nestedValue]) =>
            renderValue(
              nestedValue,
              formatFieldLabel(field),
              `${path}.${field}`,
            ),
          )}
        </dd>
      </div>
    );
  };

  return (
    <dl>
      {Object.entries(resource)
        .filter(([field]) => !['resourceType', 'id'].includes(field))
        .map(([field, value]) =>
          renderValue(value, formatFieldLabel(field), field),
        )}
    </dl>
  );
};

export const ResourceSummaryContent: React.FC<{ resource: any }> = ({
  resource,
}) => <FriendlyResourceAttributes resource={resource} />;

export interface ResourceSummaryDialogProps {
  resourceType: string;
  resourceId: string;
  resource?: object;
  isLoading: boolean;
  hasError: boolean;
  onClose: () => void;
}

export const ResourceSummaryDialog: React.FC<ResourceSummaryDialogProps> = ({
  resourceType,
  resourceId,
  resource,
  isLoading,
  hasError,
  onClose,
}) => {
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

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/45 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="resource-summary-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[calc(100dvh-1rem)] w-full max-w-2xl flex-col overflow-hidden rounded-t-xl bg-white shadow-xl sm:max-h-[85vh] sm:rounded-lg"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-gray-200 px-4 py-3 sm:px-5 sm:py-4">
          <div className="min-w-0">
            <h2
              id="resource-summary-title"
              className="text-base font-semibold text-gray-900"
            >
              {resourceType} Summary
            </h2>
            <p className="mt-1 break-all font-mono text-xs text-gray-500">
              {resourceType}/{resourceId}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded text-2xl text-gray-500 hover:bg-gray-100 hover:text-gray-800 sm:h-8 sm:w-8 sm:text-xl"
            aria-label="Close resource summary"
          >
            ×
          </button>
        </div>

        <div className="flex-1 overscroll-contain overflow-y-auto px-4 py-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-5 sm:py-4">
          {isLoading ? (
            <p className="text-sm text-gray-600">Loading resource summary…</p>
          ) : hasError ? (
            <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              Unable to load this resource summary.
            </p>
          ) : resource ? (
            <ResourceSummaryContent resource={resource} />
          ) : (
            <p className="text-sm text-gray-600">
              No summary fields were returned for this resource.
            </p>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default ResourceSummaryDialog;
