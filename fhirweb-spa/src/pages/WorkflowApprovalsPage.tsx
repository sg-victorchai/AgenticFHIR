import { FormEvent, ReactNode, useCallback, useEffect, useState } from 'react';
import {
  decideWorkflowApproval,
  getWorkflowApprovalInstance,
  getServiceCapabilities,
  listMyOperationGroups,
  listMyPendingWorkflowApprovals,
  OperationGroupSummary,
  reassignWorkflowApproval,
  WorkflowApprovalInstance,
} from '../services/configuredAssetsService';
import {
  listServiceChangeSets,
  type ServiceChangeSet,
} from '../services/serviceChangeSetService';

const dateTime = (value?: string) => {
  if (!value) return 'No deadline';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
};

export default function WorkflowApprovalsPage() {
  const [initialSelection] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return {
      sandboxId: params.get('sandbox')?.trim() || '',
      instanceId: params.get('instance')?.trim() || '',
    };
  });
  const [sandboxId, setSandboxId] = useState(initialSelection.sandboxId);
  const [sandboxInput, setSandboxInput] = useState(initialSelection.sandboxId);
  const [busy, setBusy] = useState(false);
  const [changeSets, setChangeSets] = useState<ServiceChangeSet[]>([]);
  const [setsError, setSetsError] = useState(false);

  useEffect(() => {
    let active = true;
    void listServiceChangeSets().then(
      (sets) => {
        if (active)
          setChangeSets(
            sets.filter((set) =>
              ['DRAFT', 'PENDING_REVIEW'].includes(set.status),
            ),
          );
      },
      () => {
        if (active) setSetsError(true);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  return (
    <ApprovalInbox
      key={sandboxId || 'live'}
      sandboxId={sandboxId || undefined}
      initialInstanceId={
        sandboxId && sandboxId === initialSelection.sandboxId
          ? initialSelection.instanceId
          : ''
      }
      busy={busy}
      setBusy={setBusy}
      environmentControls={
        <section
          aria-label="Approval environment"
          className={`border-l-4 p-3 ${sandboxId ? 'border-amber-500 bg-amber-50' : 'border-cyan-700 bg-cyan-50'}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="break-all text-sm font-semibold">
              {sandboxId ? `Sandbox: ${sandboxId}` : 'Live approvals'}
            </p>
            {sandboxId && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setSandboxId('')}
                className="rounded border border-slate-400 bg-white px-3 py-1.5 text-sm disabled:opacity-50"
              >
                Return to live
              </button>
            )}
          </div>
          {changeSets.length > 0 && (
            <label className="mt-3 block text-sm">
              Available onboarding sets
              <select
                value={
                  changeSets.some(
                    (set) => set.serviceChangeSetId === sandboxInput,
                  )
                    ? sandboxInput
                    : ''
                }
                onChange={(event) => setSandboxInput(event.target.value)}
                disabled={busy}
                className="mt-1 block w-full rounded border border-slate-300 bg-white p-2"
              >
                <option value="">Select onboarding set</option>
                {changeSets.map((set) => (
                  <option
                    key={set.serviceChangeSetId}
                    value={set.serviceChangeSetId}
                  >
                    {set.title || 'Onboarding set'} ({set.serviceChangeSetId})
                  </option>
                ))}
              </select>
            </label>
          )}
          <form
            aria-label="Select sandbox"
            onSubmit={(event) => {
              event.preventDefault();
              if (!busy && sandboxInput.trim())
                setSandboxId(sandboxInput.trim());
            }}
            className="mt-3 flex flex-wrap items-end gap-2"
          >
            <label className="min-w-0 flex-1 text-sm">
              Onboarding set ID
              <input
                value={sandboxInput}
                onChange={(event) => setSandboxInput(event.target.value)}
                disabled={busy}
                className="mt-1 block w-full rounded border border-slate-300 bg-white p-2"
                placeholder="Service change set ID"
              />
            </label>
            <button
              type="submit"
              disabled={busy || !sandboxInput.trim()}
              className="rounded border border-cyan-700 bg-white px-3 py-2 text-sm text-cyan-900 disabled:opacity-50"
            >
              Open sandbox
            </button>
          </form>
          {setsError && (
            <p className="mt-2 text-xs text-amber-900">
              Unable to load onboarding sets. Enter an onboarding set ID to open
              an accessible sandbox.
            </p>
          )}
        </section>
      }
    />
  );
}

function ApprovalInbox({
  sandboxId,
  initialInstanceId,
  busy,
  setBusy,
  environmentControls,
}: {
  sandboxId?: string;
  initialInstanceId: string;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  environmentControls: ReactNode;
}) {
  const [instances, setInstances] = useState<WorkflowApprovalInstance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [nextApproval, setNextApproval] =
    useState<WorkflowApprovalInstance | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [decision, setDecision] = useState<{
    instance: WorkflowApprovalInstance;
    action: 'approve' | 'reject';
  } | null>(null);
  const [comment, setComment] = useState('');
  const [instanceId, setInstanceId] = useState(initialInstanceId);
  const [reassignTarget, setReassignTarget] =
    useState<WorkflowApprovalInstance | null>(null);
  const [newAssignee, setNewAssignee] = useState('');
  const [myUserId, setMyUserId] = useState('');
  const [myGroups, setMyGroups] = useState<OperationGroupSummary[]>([]);

  useEffect(() => {
    let active = true;
    void Promise.all([getServiceCapabilities(), listMyOperationGroups()]).then(
      ([capabilities, groups]) => {
        if (!active) return;
        setMyUserId(capabilities.userId || '');
        setMyGroups(groups);
      },
      () => {
        if (active) {
          setMyUserId('');
          setMyGroups([]);
        }
      },
    );
    return () => {
      active = false;
    };
  }, []);

  const reload = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setInstances(await listMyPendingWorkflowApprovals(sandboxId));
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Unable to load pending approvals.',
      );
    } finally {
      setLoading(false);
    }
  }, [sandboxId]);

  useEffect(() => {
    void reload();
  }, [reload, refresh]);

  const submitDecision = async (event: FormEvent) => {
    event.preventDefault();
    if (
      !decision ||
      busy ||
      !canReassign(decision.instance) ||
      (decision.action === 'reject' && !comment.trim())
    )
      return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await decideWorkflowApproval(
        decision.instance.id,
        decision.action,
        comment.trim() || undefined,
        sandboxId,
      );
      setNotice(
        `Approval ${decision.action === 'approve' ? 'approved' : 'rejected'}.`,
      );
      setNextApproval(updated.pendingApproval ? updated : null);
      setInstances((current) =>
        current.filter((instance) => instance.id !== decision.instance.id),
      );
      setDecision(null);
      setComment('');
      setRefresh((value) => value + 1);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : `Unable to ${decision.action} this request.`,
      );
    } finally {
      setBusy(false);
    }
  };

  const openInstance = async (event: FormEvent) => {
    event.preventDefault();
    if (!instanceId.trim() || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const instance = await getWorkflowApprovalInstance(
        instanceId.trim(),
        sandboxId,
      );
      if (!instance.pendingApproval) {
        setInstances([]);
        setError('This WorkflowInstance has no pending approval.');
      } else {
        setInstances([instance]);
        setNotice('Opened pending approval by instance ID.');
      }
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Unable to load this WorkflowInstance.',
      );
    } finally {
      setBusy(false);
    }
  };

  const canReassign = (instance: WorkflowApprovalInstance) => {
    const pending = instance.pendingApproval;
    return Boolean(
      (pending && pending.assignedTo == null && pending.group == null) ||
      (myUserId && pending?.assignedTo === myUserId) ||
      (pending?.group &&
        myGroups.some(
          (group) => group.active && group.groupCode === pending.group,
        )),
    );
  };

  const submitReassign = async (event: FormEvent) => {
    event.preventDefault();
    if (!reassignTarget || !newAssignee.trim() || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await reassignWorkflowApproval(
        reassignTarget.id,
        newAssignee.trim(),
        comment.trim() || undefined,
        sandboxId,
      );
      setNotice(`Approval reassigned to ${newAssignee.trim()}.`);
      setReassignTarget(null);
      setNewAssignee('');
      setComment('');
      setRefresh((value) => value + 1);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Unable to reassign this approval.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-7">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-cyan-700">
            Workflow operations
          </p>
          <h1 className="text-2xl font-semibold text-slate-900">
            My Approvals
          </h1>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => setRefresh((value) => value + 1)}
          className="rounded border border-slate-300 px-3 py-2 text-sm disabled:opacity-50"
        >
          Refresh
        </button>
      </header>
      {environmentControls}
      {error && (
        <div
          role="alert"
          className="border-l-4 border-rose-500 bg-rose-50 p-3 text-sm text-rose-900"
        >
          <p>{error}</p>
        </div>
      )}
      {notice && (
        <p
          role="status"
          className="border-l-4 border-emerald-500 bg-emerald-50 p-3 text-sm text-emerald-900"
        >
          {notice}
        </p>
      )}
      {nextApproval?.pendingApproval && (
        <p
          role="status"
          className="border-l-4 border-cyan-600 bg-cyan-50 p-3 text-sm text-cyan-900"
        >
          Next approval:{' '}
          {nextApproval.pendingApproval.stageId ||
            nextApproval.currentStage ||
            'Pending'}
          {nextApproval.pendingApproval.assignedTo &&
            ` · Assigned to ${nextApproval.pendingApproval.assignedTo}`}
          {nextApproval.pendingApproval.group &&
            ` · Operation group ${nextApproval.pendingApproval.group}`}
        </p>
      )}
      {loading ? (
        <p role="status">Loading pending approvals…</p>
      ) : !error && !instances.length ? (
        <p className="border-y border-slate-200 py-6 text-sm text-slate-600">
          No pending approvals assigned to you or your operation groups.
        </p>
      ) : null}
      <ul className="divide-y divide-slate-200 border-y border-slate-200">
        {instances.map((instance) => {
          const pending = instance.pendingApproval || {};
          return (
            <li key={instance.id} className="space-y-3 py-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-semibold">
                    {instance.subject?.display ||
                      instance.subject?.reference ||
                      instance.subjectReference?.display ||
                      instance.subjectReference?.reference ||
                      `WorkflowInstance/${instance.id}`}
                  </h2>
                  <p className="text-sm text-slate-600">
                    {instance.definition?.display ||
                      instance.definition?.reference ||
                      'Workflow'}{' '}
                    ·{' '}
                    {pending.stageId ||
                      instance.currentStage ||
                      'Approval pending'}
                  </p>
                  <p className="text-xs text-slate-500">
                    Requested by {pending.requestedBy || 'Not recorded'} ·{' '}
                    {dateTime(pending.requestedAt)} · Deadline{' '}
                    {dateTime(pending.deadline)}
                  </p>
                  {pending.assignedTo && (
                    <p className="text-xs text-slate-600">
                      Assigned to: {pending.assignedTo}
                    </p>
                  )}
                  {pending.group && (
                    <p className="text-xs text-slate-600">
                      Operation group: {pending.group}
                    </p>
                  )}
                  {pending.comment && (
                    <p className="mt-1 text-sm">{pending.comment}</p>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy || !canReassign(instance)}
                    onClick={() => {
                      setDecision({ instance, action: 'approve' });
                      setComment('');
                    }}
                    className="rounded bg-emerald-700 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={busy || !canReassign(instance)}
                    onClick={() => {
                      setDecision({ instance, action: 'reject' });
                      setComment('');
                    }}
                    className="rounded border border-rose-600 px-3 py-2 text-sm text-rose-800 disabled:opacity-50"
                  >
                    Reject
                  </button>
                  {canReassign(instance) && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setReassignTarget(instance);
                        setNewAssignee('');
                        setComment('');
                      }}
                      className="rounded border border-slate-300 px-3 py-2 text-sm disabled:opacity-50"
                    >
                      Reassign
                    </button>
                  )}
                </div>
              </div>
              {!canReassign(instance) && (
                <p className="text-sm text-slate-600">
                  This approval is assigned to another user or operation group.
                </p>
              )}
              {!!instance.approvalHistory?.length && (
                <details className="text-sm">
                  <summary className="cursor-pointer text-cyan-800">
                    Approval history ({instance.approvalHistory.length})
                  </summary>
                  <ol className="mt-2 space-y-1">
                    {[...instance.approvalHistory]
                      .reverse()
                      .map((entry, index) => (
                        <li
                          key={index}
                          className="border-l-2 border-slate-200 pl-3"
                        >
                          {String(entry.decision || entry.type || 'Action')} ·{' '}
                          {String(
                            entry.decidedBy ||
                              entry.reassignedBy ||
                              'Unknown user',
                          )}{' '}
                          ·{' '}
                          {dateTime(
                            String(entry.decidedAt || entry.reassignedAt || ''),
                          )}
                          {entry.comment ? ` · ${String(entry.comment)}` : ''}
                        </li>
                      ))}
                  </ol>
                </details>
              )}
            </li>
          );
        })}
      </ul>
      <form
        aria-label="Open approval by instance ID"
        onSubmit={(event) => void openInstance(event)}
        className="grid gap-2 border-t border-slate-200 pt-4 sm:grid-cols-[1fr_auto] sm:items-end"
      >
        <label className="text-sm">
          WorkflowInstance ID
          <input
            value={instanceId}
            onChange={(event) => setInstanceId(event.target.value)}
            className="mt-1 block w-full rounded border border-slate-300 p-2"
            placeholder="Known instance ID"
          />
        </label>
        <button
          type="submit"
          disabled={busy || !instanceId.trim()}
          className="rounded border border-slate-300 px-3 py-2 text-sm disabled:opacity-50"
        >
          Open instance
        </button>
      </form>
      {decision && (
        <form
          aria-label={`${decision.action} approval`}
          onSubmit={(event) => void submitDecision(event)}
          className="space-y-3 border border-slate-300 bg-white p-4"
        >
          <h2 className="font-semibold">
            {decision.action === 'approve'
              ? 'Approve request'
              : 'Reject request'}
          </h2>
          <p className="text-sm text-slate-600">
            WorkflowInstance/{decision.instance.id} ·{' '}
            {decision.instance.pendingApproval?.stageId ||
              decision.instance.currentStage}
          </p>
          <label className="block text-sm">
            Comment
            {decision.action === 'reject' ? ' (required)' : ' (optional)'}
            <textarea
              rows={3}
              required={decision.action === 'reject'}
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              className="mt-1 block w-full rounded border border-slate-300 p-2"
            />
          </label>
          <p className="text-xs text-slate-600">
            The server derives your identity from the authenticated session; the
            request does not submit a user identity.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setDecision(null)}
              className="rounded border border-slate-300 px-3 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                busy ||
                !canReassign(decision.instance) ||
                (decision.action === 'reject' && !comment.trim())
              }
              className="rounded bg-cyan-800 px-3 py-2 text-sm text-white disabled:opacity-50"
            >
              {busy
                ? 'Submitting…'
                : decision.action === 'approve'
                  ? 'Confirm approval'
                  : 'Confirm rejection'}
            </button>
          </div>
        </form>
      )}
      {reassignTarget && (
        <form
          aria-label="Reassign approval"
          onSubmit={(event) => void submitReassign(event)}
          className="space-y-3 border border-slate-300 bg-white p-4"
        >
          <h2 className="font-semibold">Reassign approval</h2>
          <p className="text-sm text-slate-600">
            WorkflowInstance/{reassignTarget.id} ·{' '}
            {reassignTarget.pendingApproval?.stageId ||
              reassignTarget.currentStage}
          </p>
          <label className="block text-sm">
            New user ID or operation group
            <input
              required
              value={newAssignee}
              onChange={(event) => setNewAssignee(event.target.value)}
              className="mt-1 block w-full rounded border border-slate-300 p-2"
              placeholder="user-id or group code"
            />
          </label>
          <label className="block text-sm">
            Comment (optional)
            <textarea
              rows={3}
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              className="mt-1 block w-full rounded border border-slate-300 p-2"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setReassignTarget(null)}
              className="rounded border border-slate-300 px-3 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || !newAssignee.trim()}
              className="rounded bg-cyan-800 px-3 py-2 text-sm text-white disabled:opacity-50"
            >
              {busy ? 'Submitting…' : 'Confirm reassignment'}
            </button>
          </div>
        </form>
      )}
    </main>
  );
}
