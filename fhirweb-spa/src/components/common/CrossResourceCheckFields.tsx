export type CheckItem = { query: string; minCount: string; message: string };

type CrossResourceCheckFieldsProps = {
  checks: CheckItem[];
  onCheckChange: (index: number, patch: Partial<CheckItem>) => void;
  onCheckRemove: (index: number) => void;
  onCheckAdd: () => void;
};

export default function CrossResourceCheckFields({
  checks,
  onCheckChange,
  onCheckRemove,
  onCheckAdd,
}: CrossResourceCheckFieldsProps) {
  return (
    <fieldset className="mt-5 space-y-3">
      <legend className="mb-2 text-sm font-semibold">
        Prerequisite checks
      </legend>
      {checks.map((item, index) => (
        <div
          key={index}
          className="grid gap-2 sm:grid-cols-[2fr_90px_2fr_auto]"
        >
          <input
            aria-label={`Search query ${index + 1}`}
            value={item.query}
            onChange={(event) =>
              onCheckChange(index, { query: event.target.value })
            }
            placeholder="Patient?_id={subject.idPart}&active=true"
            className="rounded border border-slate-300 px-3 py-2 font-mono text-xs"
          />
          <input
            aria-label={`Minimum count ${index + 1}`}
            type="number"
            min="0"
            value={item.minCount}
            onChange={(event) =>
              onCheckChange(index, { minCount: event.target.value })
            }
            className="rounded border border-slate-300 px-2 py-2"
          />
          <input
            aria-label={`Check message ${index + 1}`}
            value={item.message}
            onChange={(event) =>
              onCheckChange(index, { message: event.target.value })
            }
            placeholder="Failure message"
            className="rounded border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={() => onCheckRemove(index)}
            className="px-2 text-rose-700"
            aria-label={`Remove check ${index + 1}`}
          >
            Remove
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={onCheckAdd}
        className="text-sm font-medium text-cyan-800"
      >
        + Add check
      </button>
    </fieldset>
  );
}
