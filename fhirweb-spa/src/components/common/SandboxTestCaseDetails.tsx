type TestDetails = {
  testId: string;
  description?: unknown;
  request?: unknown;
  expect?: unknown;
  lastResult?: unknown;
  lastDetail?: unknown;
};

function valueText(value: unknown): string {
  if (value === undefined || value === null) return 'Not available';
  return typeof value === 'string' ? value : JSON.stringify(value, null, 2);
}

export default function SandboxTestCaseDetails({
  test,
}: {
  test: TestDetails;
}) {
  return (
    <dl className="mt-2 grid gap-3 text-sm md:grid-cols-2 xl:grid-cols-4">
      {[
        ['Purpose', test.description || 'No description provided'],
        ['Input', test.request],
        ['Expected output', test.expect],
        [
          'Actual output',
          test.lastDetail != null
            ? {
                ...(test.lastResult ? { result: test.lastResult } : {}),
                ...(typeof test.lastDetail === 'object' &&
                !Array.isArray(test.lastDetail)
                  ? test.lastDetail
                  : { details: test.lastDetail }),
              }
            : test.lastResult
              ? { result: test.lastResult, details: 'Not available' }
              : 'Not run',
        ],
      ].map(([label, value]) => (
        <div key={String(label)} className="min-w-0">
          <dt className="font-medium text-slate-600">{String(label)}</dt>
          <dd>
            <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words font-mono text-xs">
              {valueText(value)}
            </pre>
          </dd>
        </div>
      ))}
    </dl>
  );
}
