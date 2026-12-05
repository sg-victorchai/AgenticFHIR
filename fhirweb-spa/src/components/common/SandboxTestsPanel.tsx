import { useEffect, useRef, useState } from 'react';
import {
  createSandboxTest,
  getSandboxRun,
  listSandboxCaptures,
  listSandboxTests,
  runSandboxTests,
  SandboxTestCase,
} from '../../services/serviceChangeSetService';
import SandboxTestCaseDetails from './SandboxTestCaseDetails';
import SandboxRunDetails from './SandboxRunDetails';

function approvalAction(test: SandboxTestCase): boolean {
  const { method, path, body } = test.request;
  if (
    method.toUpperCase() !== 'POST' ||
    !/\/WorkflowInstance\/[^/?]+\/\$(approve|reject|reassign|transition)(?:\?|$)/i.test(
      path,
    )
  )
    return false;
  if (/\/\$(approve|reject|reassign)(?:\?|$)/i.test(path)) return true;
  const query = path.split('?')[1];
  const action = query ? new URLSearchParams(query).get('actionId') : null;
  if (
    action &&
    ['$approve', '$reject', '$reassign'].includes(action.toLowerCase())
  )
    return true;
  if (
    !body ||
    typeof body !== 'object' ||
    !('parameter' in body) ||
    !Array.isArray(body.parameter)
  )
    return false;
  return body.parameter.some(
    (parameter: unknown) =>
      !!parameter &&
      typeof parameter === 'object' &&
      'name' in parameter &&
      parameter.name === 'actionId' &&
      'valueString' in parameter &&
      typeof parameter.valueString === 'string' &&
      ['$approve', '$reject', '$reassign'].includes(
        parameter.valueString.toLowerCase(),
      ),
  );
}

function approvalInboxLink(changeSetId: string, test: SandboxTestCase): string {
  const params = new URLSearchParams({ sandbox: changeSetId });
  const instance = test.request.path.match(
    /\/WorkflowInstance\/([^/?]+)\//i,
  )?.[1];
  if (instance) {
    try {
      params.set('instance', decodeURIComponent(instance));
    } catch {
      return `/smartapp/my-approvals?${params}`;
    }
  }
  return `/smartapp/my-approvals?${params}`;
}

export default function SandboxTestsPanel({
  changeSetId,
  canEdit,
  onChanged,
}: {
  changeSetId: string;
  canEdit: boolean;
  onChanged?: () => void;
}) {
  const [tests, setTests] = useState<SandboxTestCase[]>([]);
  const [testId, setTestId] = useState('');
  const [description, setDescription] = useState('');
  const [method, setMethod] = useState('POST');
  const [path, setPath] = useState('/fhir/r5/');
  const [body, setBody] = useState('');
  const [expectedStatus, setExpectedStatus] = useState('201');
  const [diagnostics, setDiagnostics] = useState('');
  const [expectedFields, setExpectedFields] = useState('');
  const [expectedCaptures, setExpectedCaptures] = useState('');
  const [results, setResults] = useState<Awaited<
    ReturnType<typeof runSandboxTests>
  > | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [runDetail, setRunDetail] = useState<Record<string, unknown> | null>(
    null,
  );
  const runOpener = useRef<HTMLButtonElement | null>(null);
  const runClose = useRef<HTMLButtonElement>(null);
  const runDialog = useRef<HTMLElement>(null);
  const runRequest = useRef(0);
  const [captures, setCaptures] = useState<
    Awaited<ReturnType<typeof listSandboxCaptures>>
  >([]);

  useEffect(() => {
    return () => {
      runRequest.current += 1;
    };
  }, [changeSetId]);

  useEffect(() => {
    if (!runDetail) return;
    runClose.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setRunDetail(null);
        runOpener.current?.focus();
      } else if (event.key === 'Tab' && runDialog.current) {
        const controls = Array.from(
          runDialog.current.querySelectorAll<HTMLElement>(
            'button:not(:disabled), summary',
          ),
        ).filter(
          (element) =>
            !(
              element.tagName === 'SUMMARY'
                ? element.parentElement?.parentElement
                : element.parentElement
            )?.closest('details:not([open])'),
        );
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [runDetail]);

  const showRun = (runId: string, opener: HTMLButtonElement) => {
    const request = ++runRequest.current;
    runOpener.current = opener;
    setError('');
    void getSandboxRun(changeSetId, runId)
      .then((detail) => {
        if (runRequest.current === request) setRunDetail(detail);
      })
      .catch((failure: unknown) => {
        if (runRequest.current === request)
          setError(
            failure instanceof Error ? failure.message : 'Unable to load run.',
          );
      });
  };

  useEffect(() => {
    let active = true;
    void Promise.all([
      listSandboxTests(changeSetId),
      listSandboxCaptures(changeSetId),
    ])
      .then(([loadedTests, loadedCaptures]) => {
        if (active) {
          setTests(loadedTests);
          setCaptures(loadedCaptures);
        }
      })
      .catch((failure: unknown) => {
        if (active)
          setError(
            failure instanceof Error
              ? failure.message
              : 'Unable to load sandbox tests.',
          );
      });
    return () => {
      active = false;
    };
  }, [changeSetId, revision]);

  const run = async (action: () => Promise<unknown>, success: string) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
      setNotice(success);
      setRevision((value) => value + 1);
      onChanged?.();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Sandbox operation failed.',
      );
    } finally {
      setBusy(false);
    }
  };

  const addTest = () =>
    void run(async () => {
      const status = Number(expectedStatus);
      if (
        !testId.trim() ||
        !path.trim() ||
        !Number.isInteger(status) ||
        status < 100 ||
        status > 599
      )
        throw new Error(
          'Provide a test ID, request path, and valid HTTP status.',
        );
      const requestBody: unknown = body.trim() ? JSON.parse(body) : undefined;
      const fields: unknown = expectedFields.trim()
        ? JSON.parse(expectedFields)
        : undefined;
      const captures: unknown = expectedCaptures.trim()
        ? JSON.parse(expectedCaptures)
        : undefined;
      if (
        fields !== undefined &&
        (!fields || typeof fields !== 'object' || Array.isArray(fields))
      )
        throw new Error('Expected fields must be a JSON object.');
      if (
        captures !== undefined &&
        (!Array.isArray(captures) ||
          captures.some(
            (item) =>
              !item ||
              typeof item !== 'object' ||
              typeof item.channel !== 'string' ||
              !item.channel.trim(),
          ))
      )
        throw new Error(
          'Expected captures must be a JSON array with a channel for each item.',
        );
      await createSandboxTest(changeSetId, {
        testId: testId.trim(),
        ...(description.trim() ? { description: description.trim() } : {}),
        request: {
          method,
          path: path.trim(),
          ...(requestBody !== undefined ? { body: requestBody } : {}),
        },
        expect: {
          status,
          ...(diagnostics.trim()
            ? { diagnosticsContains: diagnostics.trim() }
            : {}),
          ...(fields !== undefined
            ? { fields: fields as Record<string, unknown> }
            : {}),
          ...(captures !== undefined
            ? { captures: captures as Array<{ channel: string }> }
            : {}),
        },
      });
      setTestId('');
      setDescription('');
      setBody('');
      setDiagnostics('');
      setExpectedFields('');
      setExpectedCaptures('');
    }, 'Test case saved.');

  return (
    <section
      className="space-y-4 border-t border-slate-200 pt-4"
      aria-label="Sandbox testing"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold">Sandbox testing</h3>
        {canEdit && (
          <button
            type="button"
            disabled={busy || !tests.length}
            onClick={() =>
              void run(
                async () => setResults(await runSandboxTests(changeSetId)),
                'Tests finished.',
              )
            }
            className="rounded bg-cyan-800 px-3 py-2 text-sm text-white disabled:opacity-50"
          >
            Run tests
          </button>
        )}
      </div>
      {canEdit ? (
        <p className="text-sm text-slate-600">
          Running tests resets sandbox data and replays enabled seeds.
        </p>
      ) : (
        <p className="text-sm text-slate-600">
          You need permission to edit this onboarding set to run tests.
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="whitespace-pre-wrap border-l-4 border-rose-500 bg-rose-50 p-3 text-sm text-rose-800"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="border-l-4 border-cyan-600 bg-cyan-50 p-3 text-sm"
        >
          {notice}
        </p>
      )}
      <div>
        <h4 className="font-medium">Test cases</h4>
        <p className="mt-1 text-xs text-slate-600">
          Approval action identifies an explicit approval, rejection, or
          reassignment request. Other cases may involve a workflow but do not
          identify a human approval action.
        </p>
        {tests.length ? (
          <ul className="divide-y divide-slate-200">
            {tests.map((test) => {
              const latest = results?.results.find(
                (result) => result.testId === test.testId,
              );
              const runId = latest?.runId || test.lastRunId;
              const time =
                test.lastRunAt && (!latest || latest.runId === test.lastRunId)
                  ? new Date(test.lastRunAt)
                  : null;
              return (
                <li
                  key={test.testId}
                  className="flex flex-wrap items-start gap-3 py-2 text-sm"
                >
                  <details>
                    <summary className="cursor-pointer">
                      <strong>{test.testId}</strong> ·{' '}
                      <span
                        className={
                          (latest?.result || test.lastResult) === 'FAILED'
                            ? 'font-bold text-rose-700'
                            : 'text-slate-700'
                        }
                      >
                        {latest?.result || test.lastResult || 'Not run'}
                      </span>
                      {approvalAction(test) && (
                        <span className="ml-2 font-medium text-amber-800">
                          Approval action
                        </span>
                      )}
                      <span className="ml-2 text-slate-600">
                        {time && !Number.isNaN(time.getTime())
                          ? `${latest || test.lastResult ? 'Last run' : 'Previous run'}: ${time.toLocaleString()}`
                          : latest || test.lastResult
                            ? 'Last run: time unavailable'
                            : 'Not run yet'}
                      </span>
                    </summary>
                    <SandboxTestCaseDetails
                      test={latest ? { ...test, lastDetail: latest } : test}
                    />
                    {approvalAction(test) && (
                      <div className="mt-3 space-y-2 text-sm text-slate-700">
                        <p>
                          Approval tests use the signed-in caller. The assigned
                          user or an authorized group member must run the test.
                          Manual decisions do not record a test result; running
                          tests resets sandbox data and replays enabled seeds.
                        </p>
                        <a
                          href={approvalInboxLink(changeSetId, test)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-cyan-800 underline"
                        >
                          Open sandbox approvals
                        </a>
                      </div>
                    )}
                    {runId && (
                      <button
                        type="button"
                        className="mt-2 text-cyan-800 underline"
                        onClick={(event) => showRun(runId, event.currentTarget)}
                      >
                        View run details
                      </button>
                    )}
                  </details>
                  {canEdit && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void run(
                          async () =>
                            setResults(
                              await runSandboxTests(changeSetId, true, [
                                test.testId,
                              ]),
                            ),
                          `Test ${test.testId} finished.`,
                        )
                      }
                      className="shrink-0 rounded border border-cyan-700 px-3 py-1 text-sm text-cyan-900 disabled:opacity-50"
                    >
                      Run
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">No test cases yet.</p>
        )}
      </div>
      {canEdit && (
        <details className="space-y-2">
          <summary className="cursor-pointer text-sm font-medium">
            Additional test case
          </summary>
          <h4 className="font-medium">Purpose</h4>
          <label className="block text-sm">
            Description
            <input
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              className="mt-1 block w-full rounded border border-slate-300 p-2"
            />
          </label>
          <h4 className="font-medium">Input</h4>
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="text-sm">
              Test ID
              <input
                value={testId}
                onChange={(event) => setTestId(event.target.value)}
                className="mt-1 block w-full rounded border border-slate-300 p-2"
              />
            </label>
            <label className="text-sm">
              Method
              <select
                value={method}
                onChange={(event) => setMethod(event.target.value)}
                className="mt-1 block w-full rounded border border-slate-300 p-2"
              >
                {['POST', 'GET', 'PUT', 'PATCH', 'DELETE'].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
          </div>
          <label className="block text-sm">
            Request path
            <input
              value={path}
              onChange={(event) => setPath(event.target.value)}
              className="mt-1 block w-full rounded border border-slate-300 p-2"
            />
          </label>
          <label className="block text-sm">
            Request body (JSON)
            <textarea
              value={body}
              onChange={(event) => setBody(event.target.value)}
              rows={5}
              className="mt-1 block w-full rounded border border-slate-300 p-2 font-mono text-xs"
            />
          </label>
          <h4 className="font-medium">Expected output</h4>
          <label className="block text-sm">
            Expected status
            <input
              type="number"
              value={expectedStatus}
              onChange={(event) => setExpectedStatus(event.target.value)}
              className="mt-1 block w-full rounded border border-slate-300 p-2"
            />
          </label>
          <label className="block text-sm">
            Expected diagnostic text (optional)
            <input
              value={diagnostics}
              onChange={(event) => setDiagnostics(event.target.value)}
              className="mt-1 block w-full rounded border border-slate-300 p-2"
            />
          </label>
          <label className="block text-sm">
            Expected response fields (JSON object)
            <textarea
              value={expectedFields}
              onChange={(event) => setExpectedFields(event.target.value)}
              rows={3}
              className="mt-1 block w-full rounded border border-slate-300 p-2 font-mono text-xs"
            />
          </label>
          <label className="block text-sm">
            Expected captures (JSON array)
            <textarea
              value={expectedCaptures}
              onChange={(event) => setExpectedCaptures(event.target.value)}
              rows={3}
              className="mt-1 block w-full rounded border border-slate-300 p-2 font-mono text-xs"
            />
          </label>
          <p className="text-sm text-slate-600">
            Actual output is available after the test runs.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={addTest}
              className="rounded border border-cyan-700 px-3 py-2 text-sm disabled:opacity-50"
            >
              Add test
            </button>
          </div>
        </details>
      )}
      {results && (
        <div role="status" className="text-sm">
          <p>
            {results.passed} passed · {results.failed} failed · {results.errors}{' '}
            errors
          </p>
          {results.results.map((result) => (
            <div key={result.testId} className="mt-2">
              <strong>
                {result.testId}: {result.result}
              </strong>
              {result.runId && (
                <button
                  type="button"
                  className="ml-2 text-cyan-800 underline"
                  onClick={(event) =>
                    showRun(result.runId!, event.currentTarget)
                  }
                >
                  View run
                </button>
              )}
              {result.failures?.length ? (
                <pre className="overflow-auto text-xs text-rose-700">
                  {JSON.stringify(result.failures, null, 2)}
                </pre>
              ) : null}
            </div>
          ))}
        </div>
      )}
      {runDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-6">
          <section
            ref={runDialog}
            role="dialog"
            aria-modal="true"
            aria-label="Run details"
            className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl"
          >
            <div className="flex justify-between gap-2 border-b border-slate-200 p-4">
              <h4 className="font-medium">Run details</h4>
              <button
                ref={runClose}
                type="button"
                onClick={() => {
                  setRunDetail(null);
                  runOpener.current?.focus();
                }}
                className="text-sm text-cyan-800 underline"
              >
                Close
              </button>
            </div>
            <SandboxRunDetails run={runDetail} />
          </section>
        </div>
      )}
      <details>
        <summary className="cursor-pointer font-medium">
          Captured actions ({captures.length})
        </summary>
        <p className="mt-2 text-sm text-slate-600">
          Outbound actions triggered by sandbox requests are recorded instead of
          sent. Captures show the channel, target and outcome, including reasons
          for refused actions, and can be checked by test cases.
        </p>
        {captures.length ? (
          <ul className="divide-y divide-slate-200">
            {captures.map((capture) => (
              <li key={capture.id} className="py-2 text-sm">
                <strong>{capture.channel}</strong> · {capture.outcome} ·{' '}
                {capture.target}
                {capture.reason && (
                  <p className="text-amber-800">{capture.reason}</p>
                )}
                <pre className="overflow-auto text-xs">
                  {JSON.stringify(capture.payload, null, 2)}
                </pre>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-2 text-sm text-slate-500">No captured actions.</p>
        )}
      </details>
    </section>
  );
}
