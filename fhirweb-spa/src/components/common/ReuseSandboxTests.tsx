import { useEffect, useRef, useState } from 'react';
import {
  getSandboxTestCase,
  listSandboxTestCases,
  type SandboxTestCase,
} from '../../services/sandboxTestCaseService';
import {
  createSandboxTest,
  getServiceChangeSet,
  listServiceChangeSets,
  type ServiceChangeSet,
} from '../../services/serviceChangeSetService';
import {
  copySandboxSeeds,
  getSandboxSeeds,
  type SandboxSeed,
} from '../../services/sandboxSeedService';

export default function ReuseSandboxTests({
  changeSetId,
  canEdit,
  existingIds,
  onChanged,
}: {
  changeSetId: string;
  canEdit: boolean;
  existingIds: string[];
  onChanged: () => void;
}) {
  const [sets, setSets] = useState<ServiceChangeSet[]>([]);
  const [setNames, setSetNames] = useState<Record<string, string>>({});
  const [sourceId, setSourceId] = useState('');
  const [cases, setCases] = useState<SandboxTestCase[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingCases, setLoadingCases] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [seeds, setSeeds] = useState<SandboxSeed[] | null>(null);
  const [seedsLoading, setSeedsLoading] = useState(false);
  const [seedError, setSeedError] = useState('');
  const generation = useRef(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setSets([]);
    setSetNames({});
    void listServiceChangeSets()
      .then(async (items) => {
        const available = items.filter(
          (item) =>
            item.serviceChangeSetId !== changeSetId &&
            item.status !== 'DISCARDED',
        );
        if (active) setSets(available);
        const generated = available.filter((item) =>
          /^Onboarding session\s+[0-9a-f-]{36}$/i.test(item.title),
        );
        const names = await Promise.all(
          generated.map(async (item) => {
            try {
              const { data } = await getServiceChangeSet(
                item.serviceChangeSetId,
              );
              if (data.serviceChangeSetId !== item.serviceChangeSetId)
                return null;
              const name = data.items?.find(
                (entry) =>
                  entry.type === 'RESOURCE_CONFIG' && entry.action !== 'DELETE',
              )?.key;
              return name
                ? ([
                    item.serviceChangeSetId,
                    `${name.replace(/([a-z0-9])([A-Z])/g, '$1 $2')} Onboarding Set`,
                  ] as const)
                : null;
            } catch {
              return null;
            }
          }),
        );
        if (active)
          setSetNames(
            Object.fromEntries(
              names.filter(
                (entry): entry is NonNullable<typeof entry> => entry !== null,
              ),
            ),
          );
      })
      .catch((failure: unknown) => {
        if (active)
          setError(
            failure instanceof Error
              ? failure.message
              : 'Unable to load onboarding sets.',
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      generation.current += 1;
    };
  }, [changeSetId]);

  const selectSource = (id: string) => {
    const request = ++generation.current;
    setSourceId(id);
    setCases([]);
    setSelected([]);
    setSeeds(null);
    setSeedsLoading(false);
    setSeedError('');
    setError('');
    setNotice('');
    if (!id) {
      setLoadingCases(false);
      return;
    }
    setLoadingCases(true);
    void listSandboxTestCases(id)
      .then((items) => {
        if (generation.current === request) setCases(items);
      })
      .catch((failure: unknown) => {
        if (generation.current === request)
          setError(
            failure instanceof Error
              ? failure.message
              : 'Unable to load source tests.',
          );
      })
      .finally(() => {
        if (generation.current === request) setLoadingCases(false);
      });
  };

  const loadSeeds = async () => {
    if (!sourceId || busy || seedsLoading) return;
    const request = generation.current;
    setSeedsLoading(true);
    setSeedError('');
    try {
      const sourceSeeds = await getSandboxSeeds(sourceId);
      if (request === generation.current) setSeeds(sourceSeeds);
    } catch (failure) {
      if (request === generation.current)
        setSeedError(
          failure instanceof Error
            ? failure.message
            : 'Unable to load source seeds.',
        );
    } finally {
      if (request === generation.current) setSeedsLoading(false);
    }
  };

  const copySeeds = async () => {
    if (
      !canEdit ||
      busy ||
      !sourceId ||
      !seeds?.some((seed) => seed.replay !== false)
    )
      return;
    if (
      !window.confirm(
        'Copy all replayable seeds from this source set into the current sandbox? This can load test resources. Existing sandbox data is not reset.',
      )
    )
      return;
    const request = generation.current;
    setBusy(true);
    setSeedError('');
    setNotice('');
    try {
      const result = await copySandboxSeeds(changeSetId, sourceId);
      if (request !== generation.current) return;
      setNotice(
        `Seed copy status: ${result.status}. Copied ${result.copied?.length ?? 0} seed run(s). Check the sandbox data before running tests.`,
      );
      onChanged();
    } catch (failure) {
      if (request === generation.current)
        setSeedError(
          failure instanceof Error
            ? failure.message
            : 'Unable to copy source seeds.',
        );
    } finally {
      if (request === generation.current) setBusy(false);
    }
  };

  const copy = async () => {
    if (!canEdit || busy || !sourceId || !selected.length) return;
    const request = generation.current;
    setBusy(true);
    setError('');
    setNotice('');
    let destinationIds: Set<string>;
    try {
      const currentTests = await listSandboxTestCases(changeSetId);
      if (generation.current !== request) return;
      destinationIds = new Set(currentTests.map((test) => test.testId));
    } catch (failure) {
      if (generation.current === request) {
        setError(
          failure instanceof Error
            ? `Unable to check destination tests: ${failure.message}`
            : 'Unable to check destination tests.',
        );
        setBusy(false);
      }
      return;
    }
    let copied = 0;
    const failures: string[] = [];
    const copiedIds: string[] = [];
    for (const id of selected) {
      if (generation.current !== request) break;
      if (destinationIds.has(id)) {
        failures.push(`${id}: already exists in this set.`);
        continue;
      }
      try {
        const test = await getSandboxTestCase(sourceId, id);
        if (generation.current !== request) break;
        const {
          lastResult,
          lastDetail,
          lastRunId,
          lastRunAt,
          lastRunVersion,
          seq,
          ...definition
        } = test;
        void lastResult;
        void lastDetail;
        void lastRunId;
        void lastRunAt;
        void lastRunVersion;
        void seq;
        if (
          definition.testId !== id ||
          !definition.request ||
          typeof definition.request !== 'object' ||
          !definition.expect ||
          typeof definition.expect !== 'object'
        )
          throw new Error(
            'Source test is missing its request or expectations.',
          );
        await createSandboxTest(
          changeSetId,
          definition as unknown as Parameters<typeof createSandboxTest>[1],
        );
        copied += 1;
        destinationIds.add(id);
        copiedIds.push(id);
      } catch (failure) {
        failures.push(
          `${id}: ${failure instanceof Error ? failure.message : 'Copy failed.'}`,
        );
      }
    }
    if (generation.current !== request) return;
    if (copied) onChanged();
    setSelected((current) => current.filter((id) => !copiedIds.includes(id)));
    setNotice(
      `${copied} test case${copied === 1 ? '' : 's'} copied. No test data seeds were copied and no tests were run.`,
    );
    if (failures.length) setError(failures.join('\n'));
    setBusy(false);
  };

  return (
    <section
      aria-label="Use existing tests"
      className="space-y-3 border-t border-slate-200 pt-4 text-sm"
    >
      <h4 className="font-semibold">Use existing tests</h4>
      <label className="block">
        Source onboarding set
        <select
          value={sourceId}
          disabled={!canEdit || loading || busy}
          onChange={(event) => selectSource(event.target.value)}
          className="mt-1 block w-full rounded border border-slate-300 bg-white p-2"
        >
          <option value="">
            {loading ? 'Loading onboarding sets...' : 'Select onboarding set'}
          </option>
          {sets.map((set) => (
            <option key={set.serviceChangeSetId} value={set.serviceChangeSetId}>
              {setNames[set.serviceChangeSetId] ||
                (/^Onboarding session\s+[0-9a-f-]{36}$/i.test(set.title)
                  ? 'Onboarding set'
                  : set.title || 'Onboarding set')}{' '}
              · {set.status} · {set.createdBy || 'Unknown author'} ·{' '}
              {set.serviceChangeSetId.slice(0, 8)}
            </option>
          ))}
        </select>
      </label>
      {loadingCases && <p role="status">Loading test cases...</p>}
      {sourceId && !loadingCases && !error && !cases.length && (
        <p>No test cases available in this set.</p>
      )}
      {!!cases.length && (
        <ul className="divide-y divide-slate-200 border-y border-slate-200">
          {cases.map((test) => {
            const request =
              test.request && typeof test.request === 'object'
                ? (test.request as Record<string, unknown>)
                : {};
            const duplicate = existingIds.includes(test.testId);
            return (
              <li key={test.testId} className="py-2">
                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    checked={selected.includes(test.testId)}
                    disabled={!canEdit || busy || duplicate}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      setSelected((current) =>
                        checked
                          ? [...current, test.testId]
                          : current.filter((id) => id !== test.testId),
                      );
                    }}
                  />
                  <span>
                    <strong>{test.testId}</strong>
                    {duplicate && ' · Already in this set'}
                    {typeof test.description === 'string' && (
                      <span className="block text-slate-600">
                        {test.description}
                      </span>
                    )}
                    <span className="block text-xs text-slate-600">
                      {typeof request.method === 'string'
                        ? request.method
                        : 'Method unavailable'}{' '}
                      {typeof request.path === 'string' ? request.path : ''}
                    </span>
                  </span>
                </label>
                <details className="mt-1 ml-5">
                  <summary className="cursor-pointer text-cyan-800">
                    Preview request and expectations
                  </summary>
                  <pre className="mt-1 max-h-60 overflow-auto whitespace-pre-wrap break-words bg-slate-50 p-2 text-xs">
                    {JSON.stringify(
                      { request: test.request, expect: test.expect },
                      null,
                      2,
                    )}
                  </pre>
                </details>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-slate-600">
        Test data seeds are not copied. Check supplier and other references
        before running. Running tests resets sandbox data and replays enabled
        seeds.
      </p>
      {sourceId && (
        <div className="space-y-2 border-l-2 border-slate-300 pl-3">
          <button
            type="button"
            disabled={busy || seedsLoading}
            onClick={() => void loadSeeds()}
            className="text-cyan-800 underline"
          >
            {seedsLoading ? 'Loading source seeds...' : 'Review source seeds'}
          </button>
          {seeds && (
            <>
              <ul className="space-y-1">
                {seeds.map((seed) => (
                  <li key={seed.runId}>
                    {seed.label || seed.runId} ·{' '}
                    {seed.replay === false ? 'Not replayed' : 'Replay enabled'}
                    {seed.loaded &&
                      ` · ${Object.entries(seed.loaded)
                        .map(([type, count]) => `${type}: ${count}`)
                        .join(', ')}`}
                  </li>
                ))}
              </ul>
              {!seeds.length && <p>No source seeds found.</p>}
              <button
                type="button"
                disabled={
                  !canEdit ||
                  busy ||
                  !seeds.some((seed) => seed.replay !== false)
                }
                onClick={() => void copySeeds()}
                className="rounded border border-cyan-700 px-3 py-1 text-cyan-900 disabled:opacity-50"
              >
                Copy all replayable source seeds
              </button>
            </>
          )}
          {seedError && (
            <p role="alert" className="text-rose-700">
              {seedError}
            </p>
          )}
        </div>
      )}
      <p className="text-slate-600">
        Approval tests run as the signed-in user. A passing test does not by
        itself verify the storage schema.
      </p>
      <button
        type="button"
        disabled={!canEdit || busy || loadingCases || !selected.length}
        onClick={() => void copy()}
        className="rounded border border-cyan-700 px-3 py-2 text-cyan-900 disabled:opacity-50"
      >
        {busy ? 'Copying...' : `Copy selected tests (${selected.length})`}
      </button>
      {notice && <p role="status">{notice}</p>}
      {error && (
        <p role="alert" className="whitespace-pre-wrap text-rose-700">
          {error}
        </p>
      )}
    </section>
  );
}
