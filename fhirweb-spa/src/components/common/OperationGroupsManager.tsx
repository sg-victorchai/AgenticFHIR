import { FormEvent, useEffect, useRef, useState } from 'react';
import { getOidcUser, hasRealmRole } from '../../services/auth/oidc';
import {
  addOperationGroupMember,
  createOperationGroup,
  deactivateOperationGroup,
  listOperationGroupMembers,
  listOperationGroupUserNames,
  listOperationGroups,
  OperationGroupMember,
  OperationGroupSummary,
  removeOperationGroupMember,
  updateOperationGroup,
} from '../../services/configuredAssetsService';

const inputClass =
  'mt-1 block w-full rounded border border-slate-300 px-3 py-2 text-sm';

export default function OperationGroupsManager() {
  const [groups, setGroups] = useState<OperationGroupSummary[]>([]);
  const [members, setMembers] = useState<
    Record<string, OperationGroupMember[]>
  >({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [userNames, setUserNames] = useState<Record<string, string>>({});
  const [namesUnavailable, setNamesUnavailable] = useState(false);
  const memberRequest = useRef(0);
  const [groupCode, setGroupCode] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [description, setDescription] = useState('');
  const [memberId, setMemberId] = useState('');
  const [effectiveEnd, setEffectiveEnd] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  const [canManage, setCanManage] = useState(false);

  useEffect(() => {
    let active = true;
    void getOidcUser()
      .then((user) => {
        if (!active) return;
        const token = user?.access_token || null;
        setCanManage(
          ['agentbuilder', 'tenant-admin', 'admin'].some((role) =>
            hasRealmRole(token, role),
          ),
        );
      })
      .catch(() => {
        if (active) setCanManage(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void listOperationGroups(false).then(
      (items) => {
        if (!active) return;
        setGroups(items);
        setError('');
      },
      (failure: unknown) => {
        if (active)
          setError(
            failure instanceof Error
              ? failure.message
              : 'Unable to load operation groups.',
          );
      },
    );
    return () => {
      active = false;
    };
  }, [revision]);

  const loadMembers = async (code: string) => {
    const requestId = ++memberRequest.current;
    setExpanded(code);
    setError('');
    setNamesUnavailable(false);
    try {
      const items = await listOperationGroupMembers(code);
      if (requestId !== memberRequest.current) return;
      setMembers((current) => ({ ...current, [code]: items }));
      try {
        const names = await listOperationGroupUserNames();
        if (requestId === memberRequest.current) setUserNames(names);
      } catch {
        if (requestId !== memberRequest.current) return;
        setUserNames({});
        setNamesUnavailable(true);
      }
    } catch (failure) {
      if (requestId !== memberRequest.current) return;
      setError(
        failure instanceof Error
          ? failure.message
          : 'Unable to load operation-group members.',
      );
    }
  };

  const create = async (event: FormEvent) => {
    event.preventDefault();
    if (!groupCode.trim() || !displayName.trim() || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const created = await createOperationGroup({
        groupCode: groupCode.trim(),
        displayName: displayName.trim(),
        ...(description.trim() ? { description: description.trim() } : {}),
      });
      setGroupCode('');
      setDisplayName('');
      setDescription('');
      setNotice(`Operation group ${created.groupCode} created.`);
      setRevision((value) => value + 1);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Unable to create operation group.',
      );
    } finally {
      setBusy(false);
    }
  };

  const editGroup = async (group: OperationGroupSummary) => {
    const nextName = window.prompt(
      'Operation group display name',
      group.displayName,
    );
    if (nextName === null || !nextName.trim()) return;
    const nextDescription = window.prompt(
      'Description (leave blank to clear)',
      group.description || '',
    );
    if (nextDescription === null) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await updateOperationGroup(group.groupCode, {
        displayName: nextName.trim(),
        description: nextDescription.trim(),
      });
      setNotice(`Operation group ${group.groupCode} updated.`);
      setRevision((value) => value + 1);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Unable to update operation group.',
      );
    } finally {
      setBusy(false);
    }
  };

  const deactivate = async (group: OperationGroupSummary) => {
    setBusy(true);
    setError('');
    try {
      const currentMembers = await listOperationGroupMembers(group.groupCode);
      const activeMembers = currentMembers.filter(
        (member) =>
          !member.revokedAt &&
          (!member.effectiveEnd ||
            Date.parse(member.effectiveEnd) > Date.now()),
      );
      if (activeMembers.length) {
        setError(
          `Revoke all ${activeMembers.length} active member(s) before deactivating this group. The backend currently checks membership independently of the group's active flag.`,
        );
        return;
      }
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Unable to verify group membership; deactivation was not attempted.',
      );
      return;
    } finally {
      setBusy(false);
    }
    if (
      !window.confirm(
        `Deactivate ${group.displayName}? Existing workflow definitions may still reference this group.`,
      )
    )
      return;
    setBusy(true);
    setError('');
    try {
      await deactivateOperationGroup(group.groupCode);
      setNotice(`Operation group ${group.groupCode} deactivated.`);
      setRevision((value) => value + 1);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Unable to deactivate operation group.',
      );
    } finally {
      setBusy(false);
    }
  };

  const addMember = async (event: FormEvent, code: string) => {
    event.preventDefault();
    if (!memberId.trim() || busy) return;
    if (
      (members[code] || []).some((member) => member.userId === memberId.trim())
    ) {
      setError(
        'This user already has a membership record for the group. The backend currently cannot re-add a revoked member with the same group code.',
      );
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const member = await addOperationGroupMember(
        code,
        memberId.trim(),
        effectiveEnd ? new Date(effectiveEnd).toISOString() : undefined,
      );
      setMembers((current) => ({
        ...current,
        [code]: [...(current[code] || []), member],
      }));
      setMemberId('');
      setEffectiveEnd('');
      setNotice(`Added ${member.userId} to ${code}.`);
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : 'Unable to add member.',
      );
    } finally {
      setBusy(false);
    }
  };

  const revokeMember = async (code: string, userId: string) => {
    if (!window.confirm(`Revoke ${userId}'s membership in ${code}?`)) return;
    setBusy(true);
    setError('');
    try {
      await removeOperationGroupMember(code, userId);
      setMembers((current) => ({
        ...current,
        [code]: (current[code] || []).map((member) =>
          member.userId === userId && !member.revokedAt
            ? { ...member, revokedAt: new Date().toISOString() }
            : member,
        ),
      }));
      setNotice(`Revoked ${userId} from ${code}.`);
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : 'Unable to revoke member.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Operation groups" className="space-y-4">
      <header>
        <h2 className="text-lg font-semibold">Operation Groups</h2>
        <p className="text-sm text-slate-600">
          Tenant-wide approval pools. These groups route workflow approvals and
          do not grant portal or API permissions.
        </p>
      </header>
      {!canManage && (
        <p
          role="status"
          className="border-l-4 border-amber-400 bg-amber-50 p-3 text-sm text-amber-950"
        >
          You can view operation groups, but group and membership changes
          require an author or tenant administrator role. Server authorization
          remains authoritative.
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="border-l-4 border-rose-500 bg-rose-50 p-3 text-sm text-rose-800"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="border-l-4 border-emerald-500 bg-emerald-50 p-3 text-sm text-emerald-800"
        >
          {notice}
        </p>
      )}
      {canManage && (
        <form
          onSubmit={create}
          aria-label="Create operation group"
          className="grid gap-3 border-y border-slate-200 py-4 sm:grid-cols-2"
        >
          <label className="text-sm">
            Group code
            <input
              required
              pattern="[A-Za-z0-9][A-Za-z0-9._-]{0,99}"
              className={inputClass}
              value={groupCode}
              onChange={(event) => setGroupCode(event.target.value)}
              placeholder="finance-approver"
            />
          </label>
          <label className="text-sm">
            Display name
            <input
              required
              className={inputClass}
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              placeholder="Finance Approvers"
            />
          </label>
          <label className="text-sm sm:col-span-2">
            Description
            <input
              className={inputClass}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>
          <button
            type="submit"
            disabled={busy || !groupCode.trim() || !displayName.trim()}
            className="w-fit rounded bg-cyan-800 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            Create operation group
          </button>
        </form>
      )}
      {!groups.length && !error && (
        <p className="text-sm text-slate-600">
          No operation groups are configured for this tenant.
        </p>
      )}
      <ul className="divide-y divide-slate-200 border-y border-slate-200">
        {groups.map((group) => (
          <li key={group.groupCode} className="space-y-3 py-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-semibold">
                  {group.displayName}{' '}
                  <code className="ml-1 text-xs font-normal text-slate-500">
                    {group.groupCode}
                  </code>
                </h3>
                {group.description && (
                  <p className="text-sm text-slate-600">{group.description}</p>
                )}
                <p className="text-xs text-slate-500">
                  {group.active ? 'Active' : 'Inactive'}
                  {group.createdAt
                    ? ` · Created ${new Date(group.createdAt).toLocaleDateString()}`
                    : ''}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="rounded border border-slate-300 px-3 py-1.5 text-sm"
                  onClick={() =>
                    expanded === group.groupCode
                      ? (memberRequest.current++, setExpanded(null))
                      : void loadMembers(group.groupCode)
                  }
                >
                  {expanded === group.groupCode
                    ? 'Hide members'
                    : 'Manage members'}
                </button>
                {canManage && (
                  <button
                    type="button"
                    disabled={busy || !group.active}
                    className="rounded border border-slate-300 px-3 py-1.5 text-sm disabled:opacity-50"
                    onClick={() => void editGroup(group)}
                  >
                    Edit
                  </button>
                )}
                {canManage && (
                  <button
                    type="button"
                    disabled={busy || !group.active}
                    className="rounded border border-rose-300 px-3 py-1.5 text-sm text-rose-800 disabled:opacity-50"
                    onClick={() => void deactivate(group)}
                  >
                    Deactivate
                  </button>
                )}
              </div>
            </div>
            {expanded === group.groupCode && (
              <div className="space-y-3 border-l-2 border-cyan-200 pl-3">
                {canManage && (
                  <form
                    aria-label={`Add member to ${group.groupCode}`}
                    onSubmit={(event) => void addMember(event, group.groupCode)}
                    className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
                  >
                    <label className="text-sm">
                      User ID
                      <input
                        required
                        className={inputClass}
                        value={memberId}
                        onChange={(event) => setMemberId(event.target.value)}
                        placeholder="user-id"
                      />
                    </label>
                    <label className="text-sm">
                      Membership ends (optional)
                      <input
                        type="datetime-local"
                        className={inputClass}
                        value={effectiveEnd}
                        onChange={(event) =>
                          setEffectiveEnd(event.target.value)
                        }
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={busy || !group.active || !memberId.trim()}
                      className="rounded bg-cyan-800 px-3 py-2 text-sm text-white disabled:opacity-50"
                    >
                      Add member
                    </button>
                  </form>
                )}
                <ul className="divide-y divide-slate-200">
                  {(members[group.groupCode] || []).map((member, index) => (
                    <li
                      key={`${member.userId}-${index}`}
                      className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
                    >
                      <span>
                        {userNames[member.userId] || member.userId}{' '}
                        {userNames[member.userId] && (
                          <span className="text-xs text-slate-500">
                            (ID: {member.userId}){' '}
                          </span>
                        )}
                        <span className="text-xs text-slate-500">
                          {member.revokedAt
                            ? 'Revoked'
                            : member.effectiveEnd &&
                                Date.parse(member.effectiveEnd) <= Date.now()
                              ? 'Expired'
                              : 'Active'}
                          {member.effectiveEnd
                            ? ` · until ${new Date(member.effectiveEnd).toLocaleString()}`
                            : ''}
                        </span>
                      </span>
                      {canManage && !member.revokedAt && (
                        <button
                          type="button"
                          disabled={busy}
                          className="text-rose-800 underline disabled:opacity-50"
                          onClick={() =>
                            void revokeMember(group.groupCode, member.userId)
                          }
                        >
                          Revoke
                        </button>
                      )}
                    </li>
                  ))}
                  {!members[group.groupCode]?.length && (
                    <li className="py-2 text-sm text-slate-600">
                      No members in this group.
                    </li>
                  )}
                </ul>
                {namesUnavailable && (
                  <p className="text-xs text-amber-900">
                    Usernames are unavailable; user IDs are shown instead.
                  </p>
                )}
                {canManage && (
                  <p className="text-xs text-amber-900">
                    The backend does not currently allow re-adding a previously
                    revoked user to the same group code.
                  </p>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
