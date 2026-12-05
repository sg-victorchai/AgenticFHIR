function display(value: unknown): string {
  if (value === null || value === undefined || value === '')
    return 'Not available';
  return typeof value === 'string' ? value : JSON.stringify(value, null, 2);
}

function JsonSection({ title, value }: { title: string; value: unknown }) {
  const count = Array.isArray(value) ? ` (${value.length})` : '';
  return (
    <details className="border-t border-slate-200 py-3">
      <summary className="cursor-pointer text-sm font-semibold text-slate-800">
        {title}
        {count}
      </summary>
      <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap break-words rounded bg-slate-100 p-3 text-xs text-slate-800">
        {Array.isArray(value) && value.length === 0 ? 'None' : display(value)}
      </pre>
    </details>
  );
}

function EvidenceSection({
  title,
  value,
  fields,
}: {
  title: string;
  value: unknown;
  fields: Array<[string, string]>;
}) {
  if (!Array.isArray(value)) return <JsonSection title={title} value={value} />;
  return (
    <details className="border-t border-slate-200 py-3">
      <summary className="cursor-pointer text-sm font-semibold text-slate-800">
        {title} ({value.length})
      </summary>
      {value.length === 0 ? (
        <p className="mt-3 text-sm text-slate-600">None</p>
      ) : (
        <ol className="mt-2 divide-y divide-slate-200">
          {value.map((item: unknown, index: number) => {
            const record =
              item && typeof item === 'object' && !Array.isArray(item)
                ? (item as Record<string, unknown>)
                : null;
            return (
              <li key={index} className="space-y-2 py-3 text-sm">
                {record ? (
                  <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
                    {fields
                      .filter(
                        ([key]) =>
                          record[key] !== null &&
                          record[key] !== undefined &&
                          record[key] !== '',
                      )
                      .map(([key, label]) => (
                        <div key={key} className="min-w-0">
                          <dt className="text-slate-600">{label}</dt>
                          <dd className="break-words font-medium">
                            {display(record[key])}
                          </dd>
                        </div>
                      ))}
                  </dl>
                ) : (
                  <p className="break-words">{display(item)}</p>
                )}
                <details>
                  <summary className="cursor-pointer text-xs text-cyan-800">
                    View details
                  </summary>
                  <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap break-words rounded bg-slate-100 p-3 text-xs">
                    {display(item)}
                  </pre>
                </details>
              </li>
            );
          })}
        </ol>
      )}
    </details>
  );
}

export default function SandboxRunDetails({
  run,
}: {
  run: Record<string, unknown>;
}) {
  const fields: Array<[string, unknown]> = [
    ['Test case', run.testId],
    ['HTTP status', run.status],
    ['Method', run.method],
    ['Path', run.path],
    ['Started', run.startedAt],
    ['Finished', run.finishedAt],
    ['Run ID', run.runId],
    ['Run type', run.kind],
    ['Source', run.via],
    ['Actor', run.actor],
  ];
  return (
    <div className="space-y-4 overflow-y-auto p-4 sm:p-5">
      <section aria-label="Run overview">
        <h5 className="font-semibold">Overview</h5>
        <dl className="mt-3 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {fields
            .filter(
              ([, value]) =>
                value !== null && value !== undefined && value !== '',
            )
            .map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-slate-600">{label}</dt>
                <dd className="break-words font-medium text-slate-900">
                  {display(value)}
                </dd>
              </div>
            ))}
        </dl>
      </section>
      <div>
        <JsonSection title="Request body" value={run.requestBody} />
        <JsonSection title="Response body" value={run.responseBody} />
        <EvidenceSection
          title="Execution steps"
          value={run.steps}
          fields={[
            ['seq', 'Sequence'],
            ['rule', 'Rule'],
            ['plugin', 'Plugin'],
            ['phase', 'Phase'],
            ['result', 'Result'],
            ['status', 'HTTP status'],
            ['message', 'Message'],
            ['durationMs', 'Duration (ms)'],
          ]}
        />
        <EvidenceSection
          title="Resource changes"
          value={run.changes}
          fields={[
            ['action', 'Action'],
            ['resourceType', 'Resource type'],
            ['id', 'Resource ID'],
            ['versionId', 'Version'],
          ]}
        />
        <EvidenceSection
          title="Captured actions"
          value={run.captures}
          fields={[
            ['channel', 'Channel'],
            ['trigger', 'Trigger'],
            ['target', 'Target'],
            ['outcome', 'Outcome'],
            ['reason', 'Reason'],
          ]}
        />
        <JsonSection title="Full run JSON" value={run} />
      </div>
    </div>
  );
}
