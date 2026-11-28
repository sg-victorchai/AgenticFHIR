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
  const [purposeChanged, setPurposeChanged] = useState(false);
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
      setEditingId(testId);
      setPayload(JSON.stringify(test, null, 2));
      setPurpose(typeof test.description === 'string' ? test.description : '');
      setPurposeChanged(false);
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
    void mutate(
      () =>
        updateSandboxTestCase(changeSetId, editingId, {
          ...(test as SandboxTestCase),
          ...(purposeChanged ? { description: purpose } : {}),
        }),
      () => 'Test case saved.',
    );
  };

  const changePurpose = (value: string) => {
    setPurpose(value);
    setPurposeChanged(true);
    try {
      const current: unknown = JSON.parse(payload);
      if (current && typeof current === 'object' && !Array.isArray(current))
        setPayload(JSON.stringify({ ...current, description: value }, null, 2));
    } catch {}
  };

  const changePayload = (value: string) => {
    setPayload(value);
    try {
      const current: unknown = JSON.parse(value);
      if (current && typeof current === 'object' && !Array.isArray(current)) {
        const description = (current as SandboxTestCase).description;
        setPurpose(typeof description === 'string' ? description : '');
        setPurposeChanged(false);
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
                  {typeof test.lastResult === 'string' &&
                    ` - ${test.lastResult}`}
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
              Edit the purpose, request input and expected output in the test
              payload. Additional fields are preserved.
            </p>
            <label className="block text-sm">
              Purpose
              <input
                value={purpose}
                onChange={(event) => changePurpose(event.target.value)}
                disabled={!canEdit || busy}
                className="mt-1 block w-full rounded border border-slate-300 p-2"
              />
            </label>
            <label className="block text-sm">
              Test payload for {editingId} (JSON)
              <textarea
                ref={editorRef}
                value={payload}
                onChange={(event) => changePayload(event.target.value)}
                disabled={!canEdit || busy}
                rows={14}
                className="mt-1 block w-full rounded border border-slate-300 p-2 font-mono text-xs"
              />
            </label>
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
