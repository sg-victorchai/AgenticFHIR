type TestDetails = {
  testId: string;
  description?: unknown;
  request?: unknown;
  expect?: { status?: unknown; [key: string]: unknown };
  lastResult?: unknown;
  lastDetail?: unknown;
};

const PRECONDITION_MARKER = '\n\nPre-condition (manual; not executed):\n';

function descriptionParts(description: unknown) {
  if (typeof description !== 'string')
    return { purpose: description, precondition: '' };
  const marker = description.lastIndexOf(PRECONDITION_MARKER);
  return marker < 0
    ? { purpose: description, precondition: '' }
    : {
        purpose: description.slice(0, marker),
        precondition: description.slice(marker + PRECONDITION_MARKER.length),
      };
}

function valueText(value: unknown): string {
  if (value === undefined || value === null) return 'Not available';
  return typeof value === 'string' ? value : JSON.stringify(value, null, 2);
}

export default function SandboxTestCaseDetails({
  test,
  historical = false,
}: {
  test: TestDetails;
  historical?: boolean;
}) {
  const description = descriptionParts(test.description);
  const actual =
    test.lastDetail && typeof test.lastDetail === 'object'
      ? (test.lastDetail as Record<string, unknown>)
      : null;
  const expectedStatus = test.expect?.status;
  const actualStatus = actual?.status;
  const statusMismatch =
    typeof expectedStatus === 'number' &&
    typeof actualStatus === 'number' &&
    expectedStatus !== actualStatus;
  return (
    <div className="mt-2 space-y-3">
      {statusMismatch && !historical && (
        <p
          role="note"
          className="border-l-4 border-amber-500 bg-amber-50 p-2 text-sm text-amber-950"
        >
          Expected HTTP {expectedStatus}, but received HTTP {actualStatus}.{' '}
          {actualStatus === 403
            ? 'The current caller is not authorized for this action. Check the approval assignment and signed-in user before rerunning.'
            : actualStatus >= 200 && actualStatus < 300 && expectedStatus >= 400
              ? 'The server accepted a request this case expected to reject; review the request fixture and active validation rules before changing the expected status.'
              : 'Review the response and test expectations before rerunning.'}
        </p>
      )}
      <dl className="grid gap-3 text-sm md:grid-cols-2 xl:grid-cols-4">
        {[
          ['Purpose', description.purpose || 'No description provided'],
          ...(description.precondition
            ? [
                [
                  'Pre-condition (manual; not executed)',
                  description.precondition,
                ],
              ]
            : []),
          ['Input', test.request],
          ['Expected output', test.expect],
          [
            historical ? 'Previous automated output' : 'Actual output',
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
              {historical && label === 'Previous automated output' ? (
                <details>
                  <summary className="cursor-pointer text-cyan-800">
                    View previous automated output
                  </summary>
                  <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words font-mono text-xs">
                    {valueText(value)}
                  </pre>
                </details>
              ) : (
                <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words font-mono text-xs">
                  {valueText(value)}
                </pre>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
