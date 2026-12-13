import type { FhirWritePreview } from '../../services/configuredAssetsService';

type EventTriggerPreviewProps = {
  resourceText: string;
  onResourceTextChange: (value: string) => void;
  onPreview: () => void;
  previewBusy: boolean;
  disabled: boolean;
  error: string;
  result: FhirWritePreview | null;
  fallbackTargetType: string;
  fallbackOperation: string;
};

export default function EventTriggerPreview({
  resourceText,
  onResourceTextChange,
  onPreview,
  previewBusy,
  disabled,
  error,
  result,
  fallbackTargetType,
  fallbackOperation,
}: EventTriggerPreviewProps) {
  return (
    <section
      aria-label="FHIR write preview"
      className="space-y-2 border-t border-slate-200 pt-3"
    >
      <div>
        <h4 className="font-semibold">Try it · dry run</h4>
        <p className="text-xs text-slate-600">
          Maps the sample resource only. This endpoint does not execute the FHIR
          write.
        </p>
      </div>
      <label className="block text-sm">
        Sample triggering resource (JSON)
        <textarea
          aria-label="Sample triggering resource"
          rows={6}
          value={resourceText}
          onChange={(event) => onResourceTextChange(event.target.value)}
          className="mt-1 block w-full rounded border border-slate-300 p-2 font-mono text-xs"
        />
      </label>
      <button
        type="button"
        disabled={disabled || previewBusy}
        onClick={onPreview}
        className="rounded border border-cyan-700 px-3 py-2 text-sm text-cyan-900 disabled:opacity-50"
      >
        {previewBusy ? 'Previewing…' : 'Preview mapped write'}
      </button>
      {error && (
        <p role="alert" className="text-sm text-rose-700">
          {error}
        </p>
      )}
      {result && (
        <div
          role="status"
          className="space-y-1 border-l-4 border-cyan-600 bg-cyan-50 p-3 text-sm"
        >
          <p>
            <strong>Target:</strong> {result.targetType || fallbackTargetType} ·{' '}
            {result.operation || fallbackOperation}
          </p>
          <pre className="overflow-auto whitespace-pre-wrap break-words text-xs">
            {JSON.stringify(result.body, null, 2)}
          </pre>
        </div>
      )}
    </section>
  );
}
