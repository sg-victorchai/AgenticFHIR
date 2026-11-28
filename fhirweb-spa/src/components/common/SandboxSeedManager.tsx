import { useEffect, useRef, useState } from 'react';
import {
  copySandboxSeeds,
  getSandboxSeeds,
  resetSandbox,
  SandboxResetResult,
  SandboxSeed,
  updateSandboxSeed,
} from '../../services/sandboxSeedService';
import { generatedSeedName } from '../../utils/sandboxSeedDisplay';
import { seedSandbox } from '../../services/serviceChangeSetService';

export interface SandboxSeedManagerProps {
  changeSetId: string;
  canEdit: boolean;
  onChanged?: () => void;
}

const countsText = (counts?: Record<string, number>) =>
  Object.entries(counts || {})
    .map(([type, count]) => `${type}: ${count}`)
    .join(', ') || 'None';
const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'Sandbox request failed.';
const detailText = (detail: unknown) =>
  typeof detail === 'string' ? detail : JSON.stringify(detail);

function Manager({ changeSetId, canEdit, onChanged }: SandboxSeedManagerProps) {
  const [seeds, setSeeds] = useState<SandboxSeed[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<SandboxResetResult | null>(null);
  const [sourceId, setSourceId] = useState('');
  const [seedInput, setSeedInput] = useState('');
  const [notice, setNotice] = useState('');
  const [copyResult, setCopyResult] = useState('');
  const generation = useRef(0);
  const callback = useRef(onChanged);
  callback.current = onChanged;

  useEffect(() => {
    const requestGeneration = ++generation.current;
    if (changeSetId.trim()) {
      setLoading(true);
      void getSandboxSeeds(changeSetId)
        .then((items) => {
          if (generation.current !== requestGeneration) return;
          setSeeds(items);
          setLoaded(true);
        })
        .catch((failure: unknown) => {
          if (generation.current === requestGeneration)
            setError(errorText(failure));
        })
        .finally(() => {
          if (generation.current === requestGeneration) setLoading(false);
        });
    }
    return () => {
      generation.current += 1;
    };
  }, [changeSetId]);

  const saveReplay = async (seed: SandboxSeed, replay: boolean) => {
    if (!canEdit || !loaded || busy) return;
    const requestGeneration = generation.current;
    setBusy(true);
    setError('');
    try {
      await updateSandboxSeed(changeSetId, seed.runId, { replay });
      if (generation.current !== requestGeneration) return;
      setSeeds((current) =>
        current.map((item) =>
          item.runId === seed.runId ? { ...item, replay } : item,
        ),
      );
      callback.current?.();
    } catch (failure) {
      if (generation.current === requestGeneration)
        setError(errorText(failure));
    } finally {
      if (generation.current === requestGeneration) setBusy(false);
    }
  };

  const addSeed = async () => {
    if (!canEdit || !loaded || busy || !seedInput.trim()) return;
    const requestGeneration = generation.current;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const data: unknown = JSON.parse(seedInput);
      await seedSandbox(
        changeSetId,
        Array.isArray(data) ? { resources: data } : { bundle: data },
      );
      if (generation.current !== requestGeneration) return;
      setSeedInput('');
      setNotice('Test data loaded.');
      callback.current?.();
      const items = await getSandboxSeeds(changeSetId);
      if (generation.current !== requestGeneration) return;
      setSeeds(items);
    } catch (failure) {
      if (generation.current === requestGeneration)
        setError(errorText(failure));
    } finally {
      if (generation.current === requestGeneration) setBusy(false);
    }
  };

  const reset = async () => {
    if (
      !canEdit ||
      !loaded ||
      busy ||
      !window.confirm("Delete the sandbox's data and load the seeds again?")
    )
      return;
    const requestGeneration = generation.current;
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const response = await resetSandbox(changeSetId);
      if (generation.current !== requestGeneration) return;
      setResult(response);
      callback.current?.();
    } catch (failure) {
      if (generation.current === requestGeneration)
        setError(errorText(failure));
    } finally {
      if (generation.current === requestGeneration) setBusy(false);
    }
  };

  const copy = async () => {
    if (!canEdit || !loaded || busy || !sourceId.trim()) return;
    const requestGeneration = generation.current;
    setBusy(true);
    setError('');
    setCopyResult('');
    try {
      const response = await copySandboxSeeds(changeSetId, sourceId.trim());
      if (generation.current !== requestGeneration) return;
      setCopyResult(`Seed copy result: ${JSON.stringify(response)}`);
      callback.current?.();
      const items = await getSandboxSeeds(changeSetId);
      if (generation.current !== requestGeneration) return;
      setSeeds(items);
    } catch (failure) {
      if (generation.current === requestGeneration)
        setError(errorText(failure));
    } finally {
      if (generation.current === requestGeneration) setBusy(false);
    }
  };

  return (
    <section aria-label="Sandbox seeds" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Sandbox seeds</h3>
        <button
          type="button"
          disabled={!canEdit || !loaded || busy}
          onClick={() => void reset()}
          className="rounded border border-rose-700 px-3 py-1 text-sm text-rose-800 disabled:opacity-50"
        >
          Reset sandbox
        </button>
      </div>
      <p className="text-sm text-slate-600">
        Seed records load directly into this sandbox. Resetting the sandbox
        removes its data, then reloads seeds marked for replay.
      </p>
      {!changeSetId.trim() && (
        <p role="status">An onboarding set is required.</p>
      )}
      {loading && <p role="status">Loading seeds...</p>}
      {error && (
        <p role="alert" className="whitespace-pre-wrap text-rose-700">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      {canEdit && (
        <div className="space-y-2">
          <label className="block text-sm">
            FHIR Bundle or resource array
            <textarea
              value={seedInput}
              onChange={(event) => setSeedInput(event.target.value)}
              rows={5}
              className="mt-1 block w-full rounded border border-slate-300 p-2 font-mono text-xs"
            />
          </label>
          <button
            type="button"
            disabled={!loaded || busy || !seedInput.trim()}
            onClick={() => void addSeed()}
            className="rounded border border-cyan-700 px-3 py-2 text-sm disabled:opacity-50"
          >
            Load test data
          </button>
        </div>
      )}
      {loaded && seeds.length === 0 && <p>No seeds.</p>}
      <ul className="space-y-3">
        {seeds.map((seed, index) => (
          <li
            key={seed.runId}
            className="space-y-2 border-b border-slate-200 pb-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h4 className="break-words font-medium">
                  {generatedSeedName(seed.loaded, index)}
                </h4>
                <p className="break-all text-xs text-slate-500">
                  Run ID: {seed.runId}
                </p>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={seed.replay !== false}
                  disabled={!canEdit || busy}
                  onChange={(event) =>
                    void saveReplay(seed, event.target.checked)
                  }
                />{' '}
                Replay this seed on reset
              </label>
            </div>
            <p className="text-sm">
              Source: {seed.source || 'Unknown'}
              {seed.copiedFrom && ` (${seed.copiedFrom})`} · Loaded:{' '}
              {countsText(seed.loaded)}
            </p>
            {(seed.actor || seed.startedAt || seed.via) && (
              <p className="text-sm text-slate-600">
                {[seed.actor, seed.startedAt, seed.via]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            )}
          </li>
        ))}
      </ul>
      <div className="space-y-2 border-t border-slate-200 pt-3">
        <label className="block text-sm">
          Copy seed data from another onboarding set
          <input
            aria-label="Source Onboarding Set ID"
            placeholder="Enter source onboarding set ID"
            value={sourceId}
            onChange={(event) => setSourceId(event.target.value)}
            disabled={!canEdit || !loaded || busy}
            className="mt-1 block w-full rounded border border-slate-300 p-2"
          />
        </label>
        <p className="text-xs text-slate-600">
          Copies replayable seed runs from that set into this sandbox. The
          source set must belong to the same tenant.
        </p>
        <button
          type="button"
          disabled={!canEdit || !loaded || busy || !sourceId.trim()}
          onClick={() => void copy()}
          className="rounded border border-cyan-700 px-3 py-1 text-sm disabled:opacity-50"
        >
          Copy seed data
        </button>
        {copyResult && (
          <p role="status" className="break-words text-sm">
            {copyResult}
          </p>
        )}
      </div>
      {result && (
        <section
          aria-label="Reset result"
          className="space-y-2 border-t border-slate-200 pt-3"
        >
          <h4 className="font-semibold">Reset result</h4>
          <p className="break-all text-sm">Run: {result.resetRunId}</p>
          <p className="text-sm">Deleted: {countsText(result.deleted)}</p>
          {result.replayed.length === 0 ? (
            <p className="text-sm">No seeds replayed.</p>
          ) : (
            <ul className="space-y-1">
              {result.replayed.map((replay, index) => {
                const seedIndex = seeds.findIndex(
                  (seed) => seed.runId === replay.seedRunId,
                );
                const seed = seedIndex >= 0 ? seeds[seedIndex] : undefined;
                return (
                  <li
                    key={`${replay.seedRunId}-${index}`}
                    className="break-words text-sm"
                  >
                    {generatedSeedName(
                      replay.loaded || seed?.loaded,
                      seedIndex >= 0 ? seedIndex : index,
                    )}
                    : status {replay.status}
                    {replay.runId && ` · run ${replay.runId}`}
                    {replay.loaded && ` · Loaded: ${countsText(replay.loaded)}`}
                    {replay.error != null &&
                      ` · Error: ${detailText(replay.error)}`}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </section>
  );
}

export function SandboxSeedManager(props: SandboxSeedManagerProps) {
  return <Manager key={props.changeSetId} {...props} />;
}

export default SandboxSeedManager;
