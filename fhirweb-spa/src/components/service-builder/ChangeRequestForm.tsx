export type ChangeRequestEdit =
  | { field: 'note' | 'element'; value: string }
  | { field: 'item'; reference: string; selected: boolean };

export default function ChangeRequestForm({
  note,
  element,
  selectedItems,
  items,
  busy,
  canSend,
  onEdit,
  onSend,
  onCancel,
}: {
  note: string;
  element: string;
  selectedItems: string[];
  items: { reference: string; label: string }[];
  busy: boolean;
  canSend: boolean;
  onEdit: (intent: ChangeRequestEdit) => void;
  onSend: () => void;
  onCancel: () => void;
}) {
  return (
    <form
      aria-label="Request changes"
      className="space-y-3 border border-slate-300 p-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSend();
      }}
    >
      <p className="text-sm">
        The onboarding set will return to Draft for the author to update and
        resubmit.
      </p>
      <label className="block text-sm font-medium">
        Requested changes
        <textarea
          required
          value={note}
          onChange={(event) =>
            onEdit({ field: 'note', value: event.target.value })
          }
          className="mt-1 block w-full rounded border border-slate-300 p-2"
          rows={4}
        />
      </label>
      {items.length > 0 && (
        <fieldset className="space-y-1 text-sm">
          <legend className="font-medium">Related items (optional)</legend>
          {items.map(({ reference, label }) => (
            <label key={reference} className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={selectedItems.includes(reference)}
                onChange={(event) =>
                  onEdit({
                    field: 'item',
                    reference,
                    selected: event.target.checked,
                  })
                }
              />
              <span>{label}</span>
            </label>
          ))}
        </fieldset>
      )}
      <label className="block text-sm font-medium">
        Element reference (optional)
        <input
          value={element}
          onChange={(event) =>
            onEdit({ field: 'element', value: event.target.value })
          }
          className="mt-1 block w-full rounded border border-slate-300 p-2"
        />
      </label>
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={!canSend}
          className="rounded border border-cyan-700 px-3 py-2 text-sm text-cyan-900 disabled:opacity-50"
        >
          Send request
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="rounded border border-slate-300 px-3 py-2 text-sm"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
