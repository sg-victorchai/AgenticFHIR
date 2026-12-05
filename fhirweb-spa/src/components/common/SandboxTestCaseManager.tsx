import { useEffect, useRef, useState } from 'react';
import {
  copySandboxTestCases,
  deleteSandboxTestCase,
  getSandboxTestCase,
  listSandboxTestCases,
  SandboxTestCase,
  updateSandboxTestCase,
} from '../../services/sandboxTestCaseService';
import SandboxTestCaseDetails from './SandboxTestCaseDetails';

export interface SandboxTestCaseManagerProps {
  changeSetId: string;
  canEdit: boolean;
  onChanged?: () => void;
}

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'Sandbox test request failed.';
const PRECONDITION_MARKER = '\n\nPre-condition (manual; not executed):\n';

const splitDescription = (description: unknown) => {
  if (typeof description !== 'string') return { purpose: '', precondition: '' };
  const marker = description.lastIndexOf(PRECONDITION_MARKER);
  return marker < 0
    ? { purpose: description, precondition: '' }
    : {
        purpose: description.slice(0, marker),
        precondition: description.slice(marker + PRECONDITION_MARKER.length),
      };
};

const joinDescription = (purpose: string, precondition: string) =>
  `${purpose.trim()}${precondition.trim() ? `${PRECONDITION_MARKER}${precondition.trim()}` : ''}`;

const objectValue = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const jsonField = (value: unknown) =>
  value === undefined ? '' : JSON.stringify(value, null, 2);

function Manager({
  changeSetId,
  canEdit,
  onChanged,
}: SandboxTestCaseManagerProps) {
  const [tests, setTests] = useState<SandboxTestCase[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [payload, setPayload] = useState('');
  const [purpose, setPurpose] = useState('');
  const [precondition, setPrecondition] = useState('');
  const [requestMethod, setRequestMethod] = useState('POST');
  const [requestPath, setRequestPath] = useState('');
  const [requestBody, setRequestBody] = useState('');
  const [expectedStatus, setExpectedStatus] = useState('');
  const [expectedDiagnostics, setExpectedDiagnostics] = useState('');
  const [expectedFields, setExpectedFields] = useState('');
  const [expectedCaptures, setExpectedCaptures] = useState('');
  const [sourceId, setSourceId] = useState('');
  const [resourceType, setResourceType] = useState('');
  const generation = useRef(0);
  const callback = useRef(onChanged);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  callback.current = onChanged;

  useEffect(() => {
    if (editingId === null) return;
    editorRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) {
        setEditingId(null);
        setError('');
        openerRef.current?.focus();
      }
      if (event.key === 'Tab' && dialogRef.current) {
        const controls = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not(:disabled), textarea:not(:disabled), input:not(:disabled)',
          ),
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
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [editingId, busy]);

  useEffect(() => {
    const current = ++generation.current;
    if (changeSetId.trim()) {
      setLoading(true);
      void listSandboxTestCases(changeSetId)
        .then((items) => {
          if (generation.current === current) {
            setTests(items);
            setLoaded(true);
          }
        })
        .catch((failure: unknown) => {
          if (generation.current === current) setError(errorText(failure));
        })
        .finally(() => {
          if (generation.current === current) setLoading(false);
        });
    }
    return () => {
      generation.current += 1;
    };
  }, [changeSetId]);

  const edit = async (testId: string) => {
    if (!canEdit || !loaded || busy) return;
    openerRef.current = document.activeElement as HTMLElement | null;
    const current = generation.current;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const test = await getSandboxTestCase(changeSetId, testId);
      if (generation.current !== current) return;
      const description = splitDescription(test.description);
      const request = objectValue(test.request);
      const expect = objectValue(test.expect);
      setEditingId(testId);
      setPayload(JSON.stringify(test, null, 2));
      setPurpose(description.purpose);
      setPrecondition(description.precondition);
      setRequestMethod(
        typeof request.method === 'string' ? request.method : 'POST',
      );
      setRequestPath(typeof request.path === 'string' ? request.path : '');
      setRequestBody(jsonField(request.body));
      setExpectedStatus(expect.status == null ? '' : String(expect.status));
      setExpectedDiagnostics(
        typeof expect.diagnosticsContains === 'string'
          ? expect.diagnosticsContains
          : '',
      );
      setExpectedFields(jsonField(expect.fields));
      setExpectedCaptures(jsonField(expect.captures));
    } catch (failure) {
      if (generation.current === current) setError(errorText(failure));
    } finally {
      if (generation.current === current) setBusy(false);
    }
  };

  const mutate = async (
    action: () => Promise<unknown>,
    success: (result: any) => string,
  ) => {
    if (!canEdit || !loaded || busy || !changeSetId.trim()) return;
    const current = generation.current;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await action();
      if (generation.current !== current) return;
      if (editingId !== null) openerRef.current?.focus();
      setEditingId(null);
      setNotice(success(result));
      callback.current?.();
      try {
        const items = await listSandboxTestCases(changeSetId);
        if (generation.current === current) setTests(items);
      } catch (failure) {
        if (generation.current === current) {
          setLoaded(false);
          setTests([]);
        }
        throw failure;
      }
    } catch (failure) {
      if (generation.current === current) setError(errorText(failure));
    } finally {
      if (generation.current === current) setBusy(false);
    }
  };

  const save = () => {
    if (!canEdit || !loaded || busy || editingId === null) return;
    let test: unknown;
    try {
      test = JSON.parse(payload);
    } catch {
      setError('Test payload must be valid JSON.');
      return;
    }
    if (
      !test ||
      typeof test !== 'object' ||
      Array.isArray(test) ||
      (test as SandboxTestCase).testId !== editingId
    ) {
      setError(
        'Test payload must be an object with a testId matching the selected test.',
      );
      return;
    }
    try {
      const request = objectValue((test as SandboxTestCase).request);
      const expect = objectValue((test as SandboxTestCase).expect);
      if (!requestPath.trim()) throw new Error('Request path is required.');

      let parsedBody: unknown;
      if (requestBody.trim()) parsedBody = JSON.parse(requestBody);
      let parsedFields: unknown;
      if (expectedFields.trim()) parsedFields = JSON.parse(expectedFields);
      if (
        parsedFields !== undefined &&
        (!parsedFields ||
          typeof parsedFields !== 'object' ||
          Array.isArray(parsedFields))
      )
        throw new Error('Expected response fields must be a JSON object.');
      let parsedCaptures: unknown;
      if (expectedCaptures.trim())
        parsedCaptures = JSON.parse(expectedCaptures);
      if (parsedCaptures !== undefined && !Array.isArray(parsedCaptures))
        throw new Error('Expected captures must be a JSON array.');

      const status = expectedStatus.trim() ? Number(expectedStatus) : undefined;
      if (
        status !== undefined &&
        (!Number.isInteger(status) || status < 100 || status > 599)
      )
        throw new Error(
          'Expected HTTP status must be an integer from 100 to 599.',
        );
      if (
        status === undefined &&
        !expectedDiagnostics.trim() &&
        parsedFields === undefined &&
        parsedCaptures === undefined
      )
        throw new Error(
          'Specify at least one expected status, diagnostic, response field, or capture.',
        );

      const updated: SandboxTestCase = {
        ...(test as SandboxTestCase),
        description: joinDescription(purpose, precondition),
        request: {
          ...request,
          method: requestMethod,
          path: requestPath.trim(),
          ...(parsedBody === undefined ? {} : { body: parsedBody }),
        },
        expect: {
          ...expect,
          ...(status === undefined ? {} : { status }),
          ...(expectedDiagnostics.trim()
            ? { diagnosticsContains: expectedDiagnostics.trim() }
            : {}),
          ...(parsedFields === undefined ? {} : { fields: parsedFields }),
          ...(parsedCaptures === undefined ? {} : { captures: parsedCaptures }),
        },
      };
      if (parsedBody === undefined)
        delete (updated.request as Record<string, unknown>).body;
      if (status === undefined)
        delete (updated.expect as Record<string, unknown>).status;
      if (!expectedDiagnostics.trim())
        delete (updated.expect as Record<string, unknown>).diagnosticsContains;
      if (parsedFields === undefined)
        delete (updated.expect as Record<string, unknown>).fields;
      if (parsedCaptures === undefined)
        delete (updated.expect as Record<string, unknown>).captures;

      void mutate(
        () => updateSandboxTestCase(changeSetId, editingId, updated),
        () => 'Test case saved.',
      );
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Review the test input and expected output.',
      );
    }
  };

  const changePayload = (value: string) => {
    setPayload(value);
    try {
      const current: unknown = JSON.parse(value);
      if (current && typeof current === 'object' && !Array.isArray(current)) {
        const test = current as SandboxTestCase;
        const description = splitDescription(test.description);
        const request = objectValue(test.request);
        const expect = objectValue(test.expect);
        setPurpose(description.purpose);
        setPrecondition(description.precondition);
        setRequestMethod(
          typeof request.method === 'string' ? request.method : 'POST',
        );
        setRequestPath(typeof request.path === 'string' ? request.path : '');
        setRequestBody(jsonField(request.body));
        setExpectedStatus(expect.status == null ? '' : String(expect.status));
        setExpectedDiagnostics(
          typeof expect.diagnosticsContains === 'string'
            ? expect.diagnosticsContains
            : '',
        );
        setExpectedFields(jsonField(expect.fields));
        setExpectedCaptures(jsonField(expect.captures));
      }
    } catch {}
  };

  const remove = (testId: string) => {
    if (
      !canEdit ||
      !loaded ||
      busy ||
      !window.confirm(`Delete test case "${testId}"?`)
    )
      return;
    void mutate(
      () => deleteSandboxTestCase(changeSetId, testId),
      () => 'Test case deleted.',
    );
  };

  return (
    <section aria-label="Sandbox test cases" className="space-y-4">
      <h3 className="font-semibold">Test cases</h3>
      {!changeSetId.trim() && (
        <p role="status">An onboarding set is required.</p>
      )}
      {loading && <p role="status">Loading test cases...</p>}
      {error && editingId === null && (
        <p role="alert" className="whitespace-pre-wrap text-rose-700">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="whitespace-pre-wrap">
          {notice}
        </p>
      )}
      {loaded && tests.length === 0 && (
        <p className="text-sm text-slate-600">No test cases.</p>
      )}
      <ul className="divide-y divide-slate-200">
        {tests.map((test) => (
          <li key={test.testId} className="space-y-2 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <details className="min-w-0 flex-1 text-sm">
                <summary className="cursor-pointer break-words">
                  <strong>{test.testId}</strong>
                  {typeof test.lastResult === 'string' && (
                    <>
                      {' - '}
                      <span
                        className={
                          test.lastResult === 'FAILED'
                            ? 'font-bold text-rose-700'
                            : 'text-slate-700'
                        }
                      >
                        {test.lastResult}
                      </span>
                    </>
                  )}
                </summary>
                <SandboxTestCaseDetails test={test} />
              </details>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={!canEdit || busy}
                  onClick={() => void edit(test.testId)}
                  className="rounded border px-3 py-1 text-sm disabled:opacity-50"
                >
                  Edit
                </button>
                <button
                  type="button"
                  disabled={!canEdit || busy}
                  onClick={() => remove(test.testId)}
                  className="rounded border border-rose-700 px-3 py-1 text-sm text-rose-800 disabled:opacity-50"
                >
                  Delete
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      {editingId !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-6">
          <section
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={`Edit test case ${editingId}`}
            className="max-h-[90vh] w-full max-w-4xl space-y-3 overflow-y-auto rounded-lg border border-slate-200 bg-white p-5 shadow-xl"
          >
            <h3 className="font-semibold">Edit test case: {editingId}</h3>
            {error && (
              <p role="alert" className="whitespace-pre-wrap text-rose-700">
                {error}
              </p>
            )}
            <p className="text-sm text-slate-600">
              Maintain the test as setup conditions, one request, and expected
              response. Additional payload fields are preserved below.
            </p>
            <label className="block text-sm">
              Purpose
              <input
                value={purpose}
                onChange={(event) => setPurpose(event.target.value)}
                disabled={!canEdit || busy}
                className="mt-1 block w-full rounded border border-slate-300 p-2"
              />
            </label>
            <section
              aria-label="Pre-condition"
              className="space-y-2 border-l-4 border-amber-400 bg-amber-50 p-3"
            >
              <label className="block text-sm font-medium">
                Pre-condition (manual setup)
                <textarea
                  value={precondition}
                  onChange={(event) => setPrecondition(event.target.value)}
                  disabled={!canEdit || busy}
                  rows={3}
                  className="mt-1 block w-full rounded border border-slate-300 bg-white p-2"
                  placeholder="Describe required seeded resources or state before this request."
                />
              </label>
              <p className="text-xs text-amber-900">
                This documents setup requirements only. The test runner does not
                create or verify pre-conditions.
              </p>
            </section>
            <section aria-label="Request input" className="space-y-3">
              <h4 className="font-medium">Input request</h4>
              <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
                <label className="block text-sm">
                  Method
                  <select
                    value={requestMethod}
                    onChange={(event) => setRequestMethod(event.target.value)}
                    disabled={!canEdit || busy}
                    className="mt-1 block w-full rounded border border-slate-300 p-2"
                  >
                    {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((method) => (
                      <option key={method}>{method}</option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm">
                  FHIR path
                  <input
                    value={requestPath}
                    onChange={(event) => setRequestPath(event.target.value)}
                    disabled={!canEdit || busy}
                    className="mt-1 block w-full rounded border border-slate-300 p-2 font-mono text-sm"
                  />
                </label>
              </div>
              <label className="block text-sm">
                Request body (JSON, optional)
                <textarea
                  ref={editorRef}
                  value={requestBody}
                  onChange={(event) => setRequestBody(event.target.value)}
                  disabled={!canEdit || busy}
                  rows={6}
                  className="mt-1 block w-full rounded border border-slate-300 p-2 font-mono text-xs"
                />
              </label>
            </section>
            <section aria-label="Expected output" className="space-y-3">
              <h4 className="font-medium">Expected output</h4>
              <label className="block text-sm">
                HTTP status
                <input
                  type="number"
                  min="100"
                  max="599"
                  value={expectedStatus}
                  onChange={(event) => setExpectedStatus(event.target.value)}
                  disabled={!canEdit || busy}
                  className="mt-1 block w-full rounded border border-slate-300 p-2"
                />
              </label>
              <label className="block text-sm">
                Response diagnostic contains (optional)
                <input
                  value={expectedDiagnostics}
                  onChange={(event) =>
                    setExpectedDiagnostics(event.target.value)
                  }
                  disabled={!canEdit || busy}
                  className="mt-1 block w-full rounded border border-slate-300 p-2"
                />
              </label>
              <label className="block text-sm">
                Expected response fields (JSON object, optional)
                <textarea
                  value={expectedFields}
                  onChange={(event) => setExpectedFields(event.target.value)}
                  disabled={!canEdit || busy}
                  rows={4}
                  className="mt-1 block w-full rounded border border-slate-300 p-2 font-mono text-xs"
                />
              </label>
              <label className="block text-sm">
                Expected captured actions (JSON array, optional)
                <textarea
                  value={expectedCaptures}
                  onChange={(event) => setExpectedCaptures(event.target.value)}
                  disabled={!canEdit || busy}
                  rows={3}
                  className="mt-1 block w-full rounded border border-slate-300 p-2 font-mono text-xs"
                />
              </label>
            </section>
            <details className="border-t border-slate-200 pt-2">
              <summary className="cursor-pointer text-sm font-medium">
                Advanced test payload (JSON)
              </summary>
              <p className="my-2 text-xs text-slate-600">
                Use this to preserve or edit additional backend fields.
                Structured fields above are applied when you save.
              </p>
              <textarea
                aria-label={`Advanced test payload for ${editingId} (JSON)`}
                value={payload}
                onChange={(event) => changePayload(event.target.value)}
                disabled={!canEdit || busy}
                rows={10}
                className="block w-full rounded border border-slate-300 p-2 font-mono text-xs"
              />
            </details>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!canEdit || busy}
                onClick={save}
                className="rounded border border-cyan-700 px-3 py-1 text-sm disabled:opacity-50"
              >
                Save test
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setEditingId(null);
                  setError('');
                  openerRef.current?.focus();
                }}
                className="rounded border px-3 py-1 text-sm"
              >
                Cancel
              </button>
            </div>
          </section>
        </div>
      )}
      <div className="space-y-2 border-t border-slate-200 pt-3">
        <h4 className="font-medium">Copy test cases</h4>
        <label className="block text-sm">
          Source Onboarding Set ID
          <input
            value={sourceId}
            onChange={(event) => setSourceId(event.target.value)}
            disabled={!canEdit || !loaded || busy}
            className="mt-1 block w-full rounded border border-slate-300 p-2"
          />
        </label>
        <label className="block text-sm">
          Resource type (optional)
          <input
            value={resourceType}
            onChange={(event) => setResourceType(event.target.value)}
            disabled={!canEdit || !loaded || busy}
            className="mt-1 block w-full rounded border border-slate-300 p-2"
          />
        </label>
        <button
          type="button"
          disabled={!canEdit || !loaded || busy || !sourceId.trim()}
          onClick={() =>
            void mutate(
              () => copySandboxTestCases(changeSetId, sourceId, resourceType),
              (result) => `Test copy result: ${JSON.stringify(result)}`,
            )
          }
          className="rounded border border-cyan-700 px-3 py-1 text-sm disabled:opacity-50"
        >
          Copy tests
        </button>
        <p className="text-sm text-slate-600">
          Test data seeds are not copied with test cases.
        </p>
      </div>
    </section>
  );
}

export function SandboxTestCaseManager(props: SandboxTestCaseManagerProps) {
  return <Manager key={props.changeSetId} {...props} />;
}

export default SandboxTestCaseManager;
