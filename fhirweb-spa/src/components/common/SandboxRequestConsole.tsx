import { FormEvent, useEffect, useRef, useState } from 'react';
import { getSandboxRun } from '../../services/serviceChangeSetService';
import {
  SandboxRequestMethod,
  SandboxRequestResult,
  sendSandboxRequest,
} from '../../services/sandboxRequestService';

function displayBody(body: string): string {
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
}

function TraceSection({ title, value }: { title: string; value: unknown }) {
  if (!Array.isArray(value)) return null;
  return (
    <section aria-label={title} className="space-y-1">
      <h5 className="text-sm font-medium">{title}</h5>
      {value.length ? (
        <ul className="divide-y divide-slate-200">
          {value.map((item: unknown, index: number) => (
            <li key={index} className="py-2">
              <pre className="overflow-auto whitespace-pre-wrap break-words text-xs">
                {JSON.stringify(item, null, 2)}
              </pre>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-slate-500">None.</p>
      )}
    </section>
  );
}

export default function SandboxRequestConsole({
  changeSetId,
  canEdit,
  onChanged,
}: {
  changeSetId: string;
  canEdit: boolean;
  onChanged?: () => void;
}) {
  const [method, setMethod] = useState<SandboxRequestMethod>('GET');
  const [path, setPath] = useState('r5/');
  const [body, setBody] = useState('');
  const [result, setResult] = useState<SandboxRequestResult | null>(null);
  const [run, setRun] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);

  useEffect(() => {
    generation.current += 1;
    setResult(null);
    setRun(null);
    setError('');
    setBusy(false);
    return () => {
      generation.current += 1;
    };
  }, [changeSetId]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canEdit || !changeSetId.trim() || busy) return;
    const current = ++generation.current;
    setBusy(true);
    setError('');
    setResult(null);
    setRun(null);
    try {
      const response = await sendSandboxRequest(
        changeSetId,
        method,
        path,
        body,
      );
      if (current !== generation.current) return;
      setResult(response);
      if (method !== 'GET' && response.status >= 200 && response.status < 300)
        onChanged?.();
      if (response.runId) {
        const detail = await getSandboxRun(changeSetId.trim(), response.runId);
        if (current === generation.current) setRun(detail);
      }
    } catch (failure) {
      if (current === generation.current)
        setError(
          failure instanceof Error
            ? failure.message
            : 'Sandbox request failed.',
        );
    } finally {
      if (current === generation.current) setBusy(false);
    }
  };

  return (
    <section
      className="space-y-4 border-t border-slate-200 pt-4"
      aria-label="Sandbox request console"
    >
      <h3 className="font-semibold">Request console</h3>
      {!changeSetId.trim() && (
        <p role="alert" className="text-sm text-rose-800">
          A service change set is required.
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
      <form onSubmit={submit} className="space-y-2">
        <div className="grid gap-2 sm:grid-cols-[10rem_1fr]">
          <label className="text-sm">
            Method
            <select
              value={method}
              onChange={(event) =>
                setMethod(event.target.value as SandboxRequestMethod)
              }
              disabled={!canEdit || busy}
              className="mt-1 block w-full rounded border border-slate-300 p-2"
            >
              {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            FHIR path
            <input
              value={path}
              onChange={(event) => setPath(event.target.value)}
              disabled={!canEdit || busy}
              className="mt-1 block w-full rounded border border-slate-300 p-2"
            />
          </label>
        </div>
        <label className="block text-sm">
          Request body (JSON)
          <textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            disabled={!canEdit || busy}
            rows={6}
            className="mt-1 block w-full rounded border border-slate-300 p-2 font-mono text-xs"
          />
        </label>
        <button
          type="submit"
          disabled={!canEdit || !changeSetId.trim() || busy}
          className="rounded bg-cyan-800 px-3 py-2 text-sm text-white disabled:opacity-50"
        >
          {busy ? 'Sending...' : 'Send'}
        </button>
      </form>
      {result && (
        <section aria-label="Response" className="space-y-2">
          <h4 className="font-medium">
            Response: {result.status} {result.statusText}
          </h4>
          {result.runId && (
            <p className="break-all text-sm">Run ID: {result.runId}</p>
          )}
          <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words bg-slate-50 p-3 text-xs">
            {displayBody(result.body)}
          </pre>
        </section>
      )}
      {run && (
        <section aria-label="Run details" className="space-y-3">
          <h4 className="font-medium">Run details</h4>
          <TraceSection title="Steps" value={run.steps} />
          <TraceSection title="Resource changes" value={run.changes} />
          <TraceSection title="Captured actions" value={run.captures} />
          <details>
            <summary className="cursor-pointer text-sm text-cyan-800">
              Full run
            </summary>
            <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words bg-slate-50 p-3 text-xs">
              {JSON.stringify(run, null, 2)}
            </pre>
          </details>
        </section>
      )}
    </section>
  );
}
