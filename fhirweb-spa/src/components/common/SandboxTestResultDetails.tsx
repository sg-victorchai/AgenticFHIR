import type {
  SandboxTestCase,
  runSandboxTests,
} from '../../services/serviceChangeSetService';
import SandboxTestCaseDetails from './SandboxTestCaseDetails';

type SandboxTestRunResult = Awaited<
  ReturnType<typeof runSandboxTests>
>['results'][number];

export default function SandboxTestResultDetails({
  test,
  result,
  error,
  historical = false,
  onViewRun,
}: {
  test: SandboxTestCase;
  result?: SandboxTestRunResult;
  error?: string;
  historical?: boolean;
  onViewRun: (runId: string, opener: HTMLButtonElement) => void;
}) {
  const failures = result ? result.failures : test.lastDetail?.failures;
  const runId = result?.runId || test.lastRunId;

  return (
    <>
      {error && (
        <p
          role="alert"
          className="mt-2 whitespace-pre-wrap border-l-4 border-rose-500 bg-rose-50 p-3 text-rose-800"
        >
          {error}
        </p>
      )}
      {!!failures?.length &&
        (result ? (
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
        test={result ? { ...test, lastDetail: result } : test}
        historical={historical}
      />
      {runId && (
        <button
          type="button"
          className="mt-2 text-cyan-800 underline"
          onClick={(event) => onViewRun(runId, event.currentTarget)}
        >
          View run details
        </button>
      )}
    </>
  );
}
