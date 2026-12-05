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
import ReuseSandboxTests from './ReuseSandboxTests';
import { getEmailTemplateExample } from '../../services/emailTemplateService';
import { oidcUserManager } from '../../services/auth/oidc';
import {
  getWorkflowApprovalInstance,
  type WorkflowApprovalInstance,
} from '../../services/configuredAssetsService';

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

function ApprovalProgress({
  changeSetId,
  test,
  setProgress,
}: {
  changeSetId: string;
  test: SandboxTestCase;
  setProgress: React.Dispatch<
    React.SetStateAction<Record<string, WorkflowApprovalInstance | null>>
  >;
}) {
  const [instance, setInstance] = useState<WorkflowApprovalInstance | null>(
    null,
  );
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const encodedId = test.request.path.match(
    /\/WorkflowInstance\/([^/?]+)\//i,
  )?.[1];

  useEffect(() => {
    let active = true;
    setInstance(null);
    setError('');
    setProgress((current) => ({
      ...current,
      [`${changeSetId}:${test.testId}`]: null,
    }));
    let instanceId: string;
    try {
      if (!encodedId) throw new Error('Workflow instance ID is unavailable.');
      instanceId = decodeURIComponent(encodedId);
    } catch {
      setError('Workflow instance ID is unavailable.');
      return;
    }
    void getWorkflowApprovalInstance(instanceId, changeSetId).then(
      (value) => {
        if (active) {
          setInstance(value);
          setProgress((current) => ({
            ...current,
            [`${changeSetId}:${test.testId}`]: value,
          }));
        }
      },
      () => {
        if (active)
          setError('Unable to load current sandbox approval progress.');
      },
    );
    return () => {
      active = false;
    };
  }, [changeSetId, encodedId, refresh, setProgress, test.testId]);

  useEffect(() => {
    const refreshProgress = () => setRefresh((value) => value + 1);
    window.addEventListener('focus', refreshProgress);
    return () => window.removeEventListener('focus', refreshProgress);
  }, []);

  return (
    <section
      aria-label="Current sandbox approval progress"
      className="mt-3 space-y-2 border-l-4 border-cyan-600 bg-cyan-50 p-3 text-sm text-slate-800"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-semibold">Current sandbox approval progress</h4>
        <button
          type="button"
          className="text-cyan-800 underline"
          onClick={() => setRefresh((value) => value + 1)}
        >
          Refresh progress
        </button>
      </div>
      {error ? (
        <p role="status">{error}</p>
      ) : !instance ? (
        <p role="status">Loading approval progress...</p>
      ) : (
        <>
          {instance.approvalHistory?.length ? (
            <ol className="list-decimal space-y-1 pl-5">
              {instance.approvalHistory.map((entry, index) => (
                <li key={index}>
                  {String(entry.stageId || 'Approval')}:{' '}
                  {String(entry.decision || entry.type || 'Action recorded')}
                  {entry.decidedBy ? ` by ${String(entry.decidedBy)}` : ''}
                </li>
              ))}
            </ol>
          ) : (
            <p>No approval decisions recorded.</p>
          )}
          {instance.pendingApproval ? (
            <>
              <p>
                Next approval:{' '}
                {instance.pendingApproval.stageId ||
                  instance.currentStage ||
                  'Pending'}
                {instance.pendingApproval.assignedTo &&
                  ` · Assigned to ${instance.pendingApproval.assignedTo}`}
                {instance.pendingApproval.group &&
                  ` · Operation group ${instance.pendingApproval.group}`}
                . Sign in as the assigned user or an authorized group member to
                continue.
              </p>
              <button
                type="button"
                className="mr-3 text-cyan-800 underline"
                onClick={() => {
                  void oidcUserManager
                    .signinRedirect({
                      prompt: 'login',
                      state: {
                        approvalReturn: approvalInboxLink(changeSetId, test),
                      },
                    })
                    .catch(() => setError('Unable to start sign-in.'));
                }}
              >
                Sign in for next approval
              </button>
            </>
          ) : (
            <p>
              No approval is currently pending
              {instance.currentStage
                ? ` · Current stage: ${instance.currentStage}`
                : ''}
              .
            </p>
          )}
          <a
            href={approvalInboxLink(changeSetId, test)}
            target="_blank"
            rel="noopener noreferrer"
            className="text-cyan-800 underline"
          >
            Open current sandbox approval
          </a>
        </>
      )}
    </section>
  );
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
  const [sampleLoading, setSampleLoading] = useState(false);
  const [sampleMessage, setSampleMessage] = useState('');
  const sampleRequest = useRef(0);
  const sampleInput = useRef({ method: 'POST', path: '/fhir/r5/', body: '' });
  const [expectedStatus, setExpectedStatus] = useState('201');
  const [diagnostics, setDiagnostics] = useState('');
  const [expectedFields, setExpectedFields] = useState('');
  const [expectedCaptures, setExpectedCaptures] = useState('');
  const [results, setResults] = useState<Awaited<
    ReturnType<typeof runSandboxTests>
  > | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showReuse, setShowReuse] = useState(false);
  const [caseErrors, setCaseErrors] = useState<Record<string, string>>({});
  const [approvalRun, setApprovalRun] = useState<{
    test: SandboxTestCase | null;
    testIds?: string[];
  } | null>(null);
  const [selectedTests, setSelectedTests] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [runDetail, setRunDetail] = useState<Record<string, unknown> | null>(
    null,
  );
  const runOpener = useRef<HTMLButtonElement | null>(null);
  const runClose = useRef<HTMLButtonElement>(null);
  const runDialog = useRef<HTMLElement>(null);
  const runRequest = useRef(0);
  const testDetails = useRef<Record<string, HTMLDetailsElement | null>>({});
  const [approvalProgress, setApprovalProgress] = useState<
    Record<string, WorkflowApprovalInstance | null>
  >({});
  const [captures, setCaptures] = useState<
    Awaited<ReturnType<typeof listSandboxCaptures>>
  >([]);

  useEffect(() => {
    return () => {
      runRequest.current += 1;
      sampleRequest.current += 1;
    };
  }, [changeSetId]);

  const loadSample = async () => {
    const {
      method: requestMethod,
      path: requestPath,
      body: requestBody,
    } = sampleInput.current;
    const match = requestPath
      .trim()
      .match(/^\/fhir\/r5\/([A-Z][A-Za-z0-9]*)\/?(?:\?.*)?$/);
    if (requestMethod !== 'POST' || !match || requestBody.trim()) return;
    const requestId = ++sampleRequest.current;
    setSampleLoading(true);
    setSampleMessage('');
    try {
      const { example } = await getEmailTemplateExample(changeSetId, match[1]);
      if (requestId !== sampleRequest.current) return;
      if (
        !example ||
        typeof example !== 'object' ||
        Array.isArray(example) ||
        example.resourceType !== match[1]
      ) {
        throw new Error(
          'The example does not match the requested resource type.',
        );
      }
      const json = JSON.stringify(example, null, 2);
      sampleInput.current.body = json;
      setBody(json);
      setSampleMessage(
        'Sample loaded. Replace placeholder values and validate the resource before saving the test.',
      );
    } catch (failure) {
      if (requestId === sampleRequest.current)
        setSampleMessage(
          failure instanceof Error
            ? `Unable to load sample: ${failure.message}`
            : 'Unable to load sample.',
        );
    } finally {
      if (requestId === sampleRequest.current) setSampleLoading(false);
    }
  };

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

  const run = async (
    action: () => Promise<unknown>,
    success: string,
    caseId?: string,
  ) => {
    setBusy(true);
    setError('');
    setNotice('');
    if (caseId) setCaseErrors((current) => ({ ...current, [caseId]: '' }));
    try {
      await action();
      setNotice(success);
      setRevision((value) => value + 1);
      onChanged?.();
    } catch (failure) {
      const message =
        failure instanceof Error
          ? failure.message
          : 'Sandbox operation failed.';
      if (caseId) {
        setCaseErrors((current) => ({ ...current, [caseId]: message }));
        if (testDetails.current[caseId])
          testDetails.current[caseId]!.open = true;
      } else setError(message);
    } finally {
      setBusy(false);
    }
  };

  const runTests = async (testIds?: string[]) => {
    if (!testIds) setCaseErrors({});
    const outcome = await runSandboxTests(changeSetId, true, testIds);
    setResults(outcome);
    for (const result of outcome.results) {
      if (result.result !== 'PASSED' && testDetails.current[result.testId])
        testDetails.current[result.testId]!.open = true;
    }
  };

  const requestTestRun = (test: SandboxTestCase | null, testIds?: string[]) => {
    if (testIds && !testIds.length) return;
    const candidates = test
      ? [test]
      : testIds
        ? tests.filter((entry) => testIds.includes(entry.testId))
        : tests;
    if (candidates.some(approvalAction)) {
      setApprovalRun({ test, testIds });
      if (test && testDetails.current[test.testId])
        testDetails.current[test.testId]!.open = true;
      return;
    }
    setApprovalRun(null);
    void run(
      () => runTests(test ? [test.testId] : testIds),
      test ? `Test ${test.testId} finished.` : 'Tests finished.',
      test?.testId,
    );
  };

  const approvalUrl = approvalRun?.test
    ? approvalInboxLink(changeSetId, approvalRun.test)
    : `/smartapp/my-approvals?${new URLSearchParams({ sandbox: changeSetId })}`;
  const approvalTest = approvalRun?.test;
  const expectedActor =
    approvalTest?.expect.fields?.['approvalHistory.0.decidedBy'];
  const expectedGroup = approvalTest?.expect.fields?.['pendingApproval.group'];
  const expectsForbidden = approvalTest?.expect.status === 403;
  const approvalOperation = approvalTest?.request.path
    .match(/\/\$(approve|reject|reassign)(?:\?|$)/i)?.[1]
    ?.toLowerCase();

  const approvalOptions = approvalRun && (
    <section
      aria-label="Approval test options"
      className="space-y-3 border-l-4 border-amber-500 bg-amber-50 p-3 text-sm text-slate-800"
    >
      <h4 className="font-semibold">Approval test options</h4>
      <ol
        aria-label="Approval test steps"
        className="list-decimal space-y-2 pl-5"
      >
        <li>
          Check the test preconditions and ensure the required approval is
          pending in the sandbox.
        </li>
        <li>
          {expectsForbidden
            ? 'Sign in as a user who is not authorized for this approval.'
            : typeof expectedActor === 'string' && expectedActor
              ? `Sign in as ${expectedActor}, the user expected in the test result. Check the current approval assignment before proceeding.`
              : 'Sign in as the assigned approver or an authorized group member. Check the current approval assignment before proceeding.'}
        </li>
        <li>
          {approvalOperation
            ? `Open sandbox approvals and ${approvalOperation} the specified request.`
            : 'Open sandbox approvals and perform the action specified in the test input.'}{' '}
          {expectsForbidden
            ? 'The expected response is HTTP 403.'
            : 'Compare the outcome with the expected output below.'}
        </li>
        {!expectsForbidden &&
          typeof expectedGroup === 'string' &&
          expectedGroup && (
            <li>
              After this action, the expected next approval is assigned to group{' '}
              {expectedGroup}. To continue the workflow, sign in as an
              authorized member; that decision is separate from this test.
            </li>
          )}
      </ol>
      <p>A manual decision does not record an automated test result.</p>
      <p>
        If the sign-in page shows your current username, select the
        switch-account icon beside it, then enter the approver's credentials.
      </p>
      <p>
        Running the test uses the signed-in user and resets sandbox data,
        including any manual decision.
      </p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className="rounded border border-cyan-700 bg-white px-3 py-2 text-cyan-900"
          onClick={() => {
            void oidcUserManager
              .signinRedirect({
                prompt: 'login',
                state: { approvalReturn: approvalUrl },
              })
              .catch((failure: unknown) => {
                const message =
                  failure instanceof Error
                    ? failure.message
                    : 'Unable to start sign-in.';
                if (approvalRun.test)
                  setCaseErrors((current) => ({
                    ...current,
                    [approvalRun.test!.testId]: message,
                  }));
                else setError(message);
              });
          }}
        >
          Sign in as approver
        </button>
        <a
          href={approvalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="self-center text-cyan-800 underline"
        >
          Open sandbox approvals
        </a>
        <button
          type="button"
          className="rounded border border-cyan-700 px-3 py-2 text-cyan-900"
          onClick={() => {
            const test = approvalRun.test;
            const testIds = approvalRun.testIds;
            setApprovalRun(null);
            void run(
              () => runTests(test ? [test.testId] : testIds),
              test ? `Test ${test.testId} finished.` : 'Tests finished.',
              test?.testId,
            );
          }}
        >
          Run as signed-in user
        </button>
        <button
          type="button"
          className="rounded border border-slate-300 px-3 py-2"
          onClick={() => setApprovalRun(null)}
        >
          Cancel
        </button>
      </div>
    </section>
  );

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
      sampleInput.current.body = '';
      sampleRequest.current += 1;
      setSampleLoading(false);
      setSampleMessage('');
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
            onClick={() => requestTestRun(null)}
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
      {canEdit && (
        <div className="border-t border-slate-200 pt-3">
          <button
            type="button"
            aria-expanded={showReuse}
            onClick={() => setShowReuse((current) => !current)}
            className="text-sm font-semibold text-cyan-800 underline"
          >
            {showReuse ? 'Hide existing tests' : 'Use existing tests'}
          </button>
          {showReuse && (
            <ReuseSandboxTests
              changeSetId={changeSetId}
              canEdit={canEdit}
              existingIds={tests.map((test) => test.testId)}
              onChanged={() => {
                setRevision((value) => value + 1);
                onChanged?.();
              }}
            />
          )}
        </div>
      )}
      {approvalRun && !approvalRun.test && approvalOptions}
      <div>
        <h4 className="font-medium">Test cases</h4>
        {canEdit && tests.length > 0 && (
          <button
            type="button"
            disabled={
              busy ||
              !selectedTests.some((id) =>
                tests.some((test) => test.testId === id),
              )
            }
            onClick={() =>
              requestTestRun(
                null,
                selectedTests.filter((id) =>
                  tests.some((test) => test.testId === id),
                ),
              )
            }
            className="mt-2 rounded border border-cyan-700 px-3 py-1 text-sm text-cyan-900 disabled:opacity-50"
          >
            Run selected tests
          </button>
        )}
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
              const failures = latest
                ? latest.failures
                : test.lastDetail?.failures;
              const progress = approvalAction(test)
                ? approvalProgress[`${changeSetId}:${test.testId}`]
                : null;
              const decisions =
                progress?.approvalHistory?.filter(
                  (entry) =>
                    entry.decision === 'approved' ||
                    entry.decision === 'rejected',
                ) || [];
              const manualStatus = progress
                ? progress.pendingApproval
                  ? `Approval progress: ${decisions.length} decision${decisions.length === 1 ? '' : 's'} recorded · approval pending`
                  : decisions.length
                    ? 'Approval decisions recorded · no approval pending'
                    : 'Approval progress: no approval pending'
                : null;
              const time =
                test.lastRunAt && (!latest || latest.runId === test.lastRunId)
                  ? new Date(test.lastRunAt)
                  : null;
              return (
                <li
                  key={test.testId}
                  className="flex flex-wrap items-start gap-3 py-2 text-sm"
                >
                  {canEdit && (
                    <input
                      type="checkbox"
                      aria-label={`Select test ${test.testId}`}
                      checked={selectedTests.includes(test.testId)}
                      disabled={busy}
                      onChange={(event) =>
                        setSelectedTests((current) =>
                          event.target.checked
                            ? [...current, test.testId]
                            : current.filter((id) => id !== test.testId),
                        )
                      }
                      className="mt-1"
                    />
                  )}
                  <details
                    ref={(element) => {
                      testDetails.current[test.testId] = element;
                    }}
                  >
                    <summary className="cursor-pointer">
                      <strong>{test.testId}</strong> ·{' '}
                      <span
                        className={
                          (latest?.result || test.lastResult) === 'FAILED'
                            ? 'font-bold text-rose-700'
                            : 'text-slate-700'
                        }
                      >
                        {latest || test.lastResult
                          ? `Last automated result: ${latest?.result || test.lastResult}`
                          : 'Not run'}
                      </span>
                      {manualStatus && (
                        <span className="ml-2 text-slate-600">
                          {manualStatus}
                        </span>
                      )}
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
                    {approvalAction(test) && (
                      <ApprovalProgress
                        key={`${changeSetId}-${revision}`}
                        changeSetId={changeSetId}
                        test={test}
                        setProgress={setApprovalProgress}
                      />
                    )}
                    {manualStatus && (latest || test.lastResult) && (
                      <p className="mt-2 text-sm text-slate-600">
                        Review readiness uses the recorded automated test
                        result. Manual decisions do not change it.
                      </p>
                    )}
                    {approvalRun?.test?.testId === test.testId &&
                      approvalOptions}
                    {caseErrors[test.testId] && (
                      <p
                        role="alert"
                        className="mt-2 whitespace-pre-wrap border-l-4 border-rose-500 bg-rose-50 p-3 text-rose-800"
                      >
                        {caseErrors[test.testId]}
                      </p>
                    )}
                    {!!failures?.length &&
                      (latest ? (
                        <div
                          role="alert"
                          className="mt-2 border-l-4 border-rose-500 bg-rose-50 p-3 text-rose-800"
                        >
                          <p className="font-medium">Test failures</p>
                          <ul className="mt-1 list-inside list-disc break-words">
                            {failures.map((failure, index) => (
                              <li key={index}>
                                {typeof failure === 'string'
                                  ? failure
                                  : JSON.stringify(failure)}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : (
                        <details className="mt-2 text-sm text-rose-800">
                          <summary className="cursor-pointer font-medium">
                            Previous automated test failures
                          </summary>
                          <ul className="mt-1 list-inside list-disc break-words">
                            {failures.map((failure, index) => (
                              <li key={index}>
                                {typeof failure === 'string'
                                  ? failure
                                  : JSON.stringify(failure)}
                              </li>
                            ))}
                          </ul>
                        </details>
                      ))}
                    <SandboxTestCaseDetails
                      test={latest ? { ...test, lastDetail: latest } : test}
                      historical={
                        approvalAction(test) &&
                        !latest &&
                        test.lastResult === 'FAILED'
                      }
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
                      onClick={() => requestTestRun(test)}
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
                onChange={(event) => {
                  sampleRequest.current += 1;
                  sampleInput.current.method = event.target.value;
                  setMethod(event.target.value);
                  setSampleLoading(false);
                  setSampleMessage('');
                }}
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
              onChange={(event) => {
                sampleRequest.current += 1;
                sampleInput.current.path = event.target.value;
                setPath(event.target.value);
                setSampleLoading(false);
                setSampleMessage('');
              }}
              onBlur={() => void loadSample()}
              className="mt-1 block w-full rounded border border-slate-300 p-2"
            />
          </label>
          <label className="block text-sm">
            Request body (JSON)
            <textarea
              value={body}
              onChange={(event) => {
                sampleRequest.current += 1;
                sampleInput.current.body = event.target.value;
                setBody(event.target.value);
                setSampleLoading(false);
                setSampleMessage('');
              }}
              rows={5}
              className="mt-1 block w-full rounded border border-slate-300 p-2 font-mono text-xs"
            />
          </label>
          <button
            type="button"
            disabled={
              sampleLoading ||
              !!body.trim() ||
              method !== 'POST' ||
              !/^\/fhir\/r5\/[A-Z][A-Za-z0-9]*\/?(?:\?.*)?$/.test(path.trim())
            }
            onClick={() => void loadSample()}
            className="rounded border border-cyan-700 px-3 py-1 text-sm text-cyan-900 disabled:opacity-50"
          >
            {sampleLoading ? 'Loading sample...' : 'Load sample JSON'}
          </button>
          {sampleMessage && (
            <p role="status" className="text-sm text-slate-600">
              {sampleMessage}
            </p>
          )}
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
              disabled={busy || sampleLoading}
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
