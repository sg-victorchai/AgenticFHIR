type WriteConfig = Record<string, unknown>;

const isObject = (value: unknown): value is WriteConfig =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value : '');
const inputClass = 'mt-1 block w-full rounded border border-slate-300 p-2';

export function fhirWriteProblems(value: WriteConfig): string[] {
  const problems: string[] = [];
  const operation = text(value.operation);
  if (!text(value.resourceType).trim())
    problems.push('A target resource type is required.');
  if (
    !['create', 'update', 'upsert'].includes(operation) &&
    !/^\$[A-Za-z][A-Za-z0-9-]*$/.test(operation)
  )
    problems.push('A valid write operation is required.');
  if (
    (operation === 'update' || operation === 'upsert') &&
    !text(value.matchOn).trim()
  )
    problems.push('A match parameter is required for update or upsert.');
  if (
    operation.startsWith('$') &&
    value.operationScope === 'instance' &&
    !text(value.instanceId).trim()
  )
    problems.push('An instance ID is required for an instance operation.');
  if (
    Array.isArray(value.mapping) &&
    value.mapping.some(
      (row) =>
        !isObject(row) ||
        !text(row.target).trim() ||
        ('source' in row && !text(row.source).trim()) ||
        (!('source' in row) && !('value' in row)),
    )
  )
    problems.push('Each mapping needs a target and a source or literal value.');
  return problems;
}

export default function FhirWriteEditor({
  value,
  onChange,
  disabled = false,
}: {
  value: WriteConfig;
  onChange: (value: WriteConfig) => void;
  disabled?: boolean;
}) {
  const operation = text(value.operation) || 'create';
  const isOperation = operation.startsWith('$');
  const rows = Array.isArray(value.mapping) ? value.mapping : [];
  const update = (key: string, next: unknown) =>
    onChange({ ...value, [key]: next });
  const updateRow = (index: number, next: WriteConfig) =>
    update(
      'mapping',
      rows.map((row, rowIndex) => (rowIndex === index ? next : row)),
    );

  return (
    <fieldset
      disabled={disabled}
      className="space-y-3 border-t border-slate-200 pt-3"
    >
      <legend className="font-semibold">FHIR write</legend>
      <label className="block text-sm">
        Target resource type
        <input
          required
          className={inputClass}
          value={text(value.resourceType)}
          onChange={(event) => update('resourceType', event.target.value)}
        />
      </label>
      <label className="block text-sm">
        Operation
        <select
          className={inputClass}
          value={isOperation ? '$operation' : operation}
          onChange={(event) =>
            update(
              'operation',
              event.target.value === '$operation' ? '$' : event.target.value,
            )
          }
        >
          <option value="create">Create</option>
          <option value="update">Update</option>
          <option value="upsert">Upsert</option>
          <option value="$operation">Run operation</option>
        </select>
      </label>
      {isOperation && (
        <label className="block text-sm">
          Operation name
          <input
            required
            pattern="\$[A-Za-z][A-Za-z0-9-]*"
            className={inputClass}
            value={operation}
            onChange={(event) => update('operation', event.target.value)}
          />
        </label>
      )}
      {(operation === 'update' || operation === 'upsert') && (
        <label className="block text-sm">
          Match on
          <input
            required
            className={inputClass}
            value={text(value.matchOn)}
            placeholder="identifier"
            onChange={(event) => update('matchOn', event.target.value)}
          />
        </label>
      )}
      {isOperation && (
        <label className="block text-sm">
          Operation scope
          <select
            className={inputClass}
            value={text(value.operationScope) || 'type'}
            onChange={(event) => update('operationScope', event.target.value)}
          >
            <option value="type">Type</option>
            <option value="instance">Instance</option>
            <option value="system">System</option>
          </select>
        </label>
      )}
      {isOperation && value.operationScope === 'instance' && (
        <label className="block text-sm">
          Instance ID (literal)
          <input
            required
            className={inputClass}
            value={text(value.instanceId)}
            onChange={(event) => update('instanceId', event.target.value)}
          />
        </label>
      )}
      <div className="space-y-2">
        <h4 className="font-medium">Field mappings</h4>
        {rows.map((entry, index) =>
          isObject(entry) ? (
            <div
              key={index}
              className="grid gap-2 border-l-2 border-slate-200 pl-3 sm:grid-cols-2"
            >
              <label className="text-sm">
                Target path {index + 1}
                <input
                  required
                  className={inputClass}
                  value={text(entry.target)}
                  onChange={(event) =>
                    updateRow(index, { ...entry, target: event.target.value })
                  }
                />
              </label>
              <label className="text-sm">
                Source type {index + 1}
                <select
                  className={inputClass}
                  value={'source' in entry ? 'source' : 'value'}
                  onChange={(event) => {
                    const next = { ...entry };
                    delete next.source;
                    delete next.value;
                    next[event.target.value] = '';
                    updateRow(index, next);
                  }}
                >
                  <option value="source">FHIRPath</option>
                  <option value="value">Literal text</option>
                </select>
              </label>
              {'source' in entry ? (
                <label className="text-sm sm:col-span-2">
                  FHIRPath {index + 1}
                  <input
                    required
                    className={inputClass}
                    value={text(entry.source)}
                    onChange={(event) =>
                      updateRow(index, { ...entry, source: event.target.value })
                    }
                  />
                </label>
              ) : typeof entry.value !== 'string' ? (
                <div className="text-sm sm:col-span-2">
                  Existing literal: <code>{JSON.stringify(entry.value)}</code>
                </div>
              ) : (
                <label className="text-sm sm:col-span-2">
                  Literal value {index + 1}
                  <input
                    className={inputClass}
                    value={entry.value}
                    onChange={(event) =>
                      updateRow(index, { ...entry, value: event.target.value })
                    }
                  />
                </label>
              )}
              <div className="flex gap-2 sm:col-span-2">
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => {
                    const next = [...rows];
                    [next[index - 1], next[index]] = [
                      next[index],
                      next[index - 1],
                    ];
                    update('mapping', next);
                  }}
                  className="text-cyan-800 underline"
                >
                  Move up
                </button>
                <button
                  type="button"
                  disabled={index === rows.length - 1}
                  onClick={() => {
                    const next = [...rows];
                    [next[index], next[index + 1]] = [
                      next[index + 1],
                      next[index],
                    ];
                    update('mapping', next);
                  }}
                  className="text-cyan-800 underline"
                >
                  Move down
                </button>
                <button
                  type="button"
                  onClick={() =>
                    update(
                      'mapping',
                      rows.filter((_, rowIndex) => rowIndex !== index),
                    )
                  }
                  className="text-rose-800 underline"
                >
                  Remove mapping
                </button>
              </div>
            </div>
          ) : (
            <pre key={index} className="overflow-auto text-xs">
              {JSON.stringify(entry)}
            </pre>
          ),
        )}
        <button
          type="button"
          onClick={() =>
            update('mapping', [...rows, { target: '', source: '' }])
          }
          className="text-cyan-800 underline"
        >
          Add mapping
        </button>
      </div>
    </fieldset>
  );
}
