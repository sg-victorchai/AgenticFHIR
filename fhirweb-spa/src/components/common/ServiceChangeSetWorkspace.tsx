import { useEffect, useState } from 'react';
import ItemHistory from './ItemHistory';
import ConfirmationDialog from './ConfirmationDialog';
import {
  getOnboardingSession,
  listOnboardingSessions,
} from '../../services/configuredAssetsService';
import {
  changeSetAction,
  ChangeSetError,
  getServiceChangeSet,
  listServiceChangeSets,
  markChangeSetStage,
  removeChangeSetItem,
  setChangeSetItemScope,
  ServiceChangeSet,
  validateServiceChangeSet,
} from '../../services/serviceChangeSetService';
import ChangeSetStageProgress from '../service-builder/ChangeSetStageProgress';
import ChangeSetOverview from '../service-builder/ChangeSetOverview';
import ChangeSetReviewActions from '../service-builder/ChangeSetReviewActions';
import ChangeRequestForm from '../service-builder/ChangeRequestForm';
import ChangeSetAutomation from '../service-builder/ChangeSetAutomation';
import ChangeSetSandboxData from '../service-builder/ChangeSetSandboxData';
import ChangeSetSandboxTests from '../service-builder/ChangeSetSandboxTests';
import ChangeSetList from '../service-builder/ChangeSetList';
import ChangeSetResources from '../service-builder/ChangeSetResources';
import {
  humanizeResourceName,
  storageBindingResource,
} from '../service-builder/changeSetModel';

const onboardingSessionId = (title: string) =>
  title.match(/^Onboarding session\s+([0-9a-f-]{36})$/i)?.[1];

const changeSetStatusLabel = (status: string) =>
  status
    .toLowerCase()
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

const safeHttpUrl = (value: string) => {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? value : null;
  } catch {
    return null;
  }
};

const linkedJson = (value: unknown) => {
  const json = JSON.stringify(value, null, 2) ?? String(value);
  return json.split(/(https?:\/\/[^\s"<>]+)/gi).map((part, index) => {
    if (!/^https?:\/\//i.test(part)) return part;
    if (!safeHttpUrl(part)) return part;
    return (
      <a
        key={`${index}-${part}`}
        href={part}
        target="_blank"
        rel="noopener noreferrer"
        className="text-cyan-800 underline underline-offset-2"
      >
        {part}
      </a>
    );
  });
};

const changeSetTitle = (
  title: string,
  sessionNames: Record<string, string>,
  items?: ServiceChangeSet['items'],
) => {
  const sessionId = onboardingSessionId(title);
  if (!sessionId) return title || 'New Onboarding Set';
  const resourceName =
    sessionNames[sessionId] ||
    items?.find((item) => item.type === 'RESOURCE_CONFIG')?.key;
  return resourceName
    ? `${humanizeResourceName(resourceName)} Onboarding Set`
    : 'Onboarding Set';
};

const formatTimestamp = (value?: string | null) => {
  if (!value) return 'Not available';
  const timestamp = new Date(value);
  return Number.isNaN(timestamp.getTime())
    ? 'Not available'
    : timestamp.toLocaleString();
};

const changeTimestamp = (
  item: NonNullable<ServiceChangeSet['items']>[number],
) =>
  item.changedAt && !Number.isNaN(Date.parse(item.changedAt))
    ? item.changedAt
    : undefined;

const changeTypeLabel = (
  item: NonNullable<ServiceChangeSet['items']>[number],
) => {
  if (item.type === 'CONFORMANCE') {
    if (item.key.includes('/StructureDefinition/'))
      return 'resource definition';
    if (item.key.includes('/SearchParameter/')) return 'search parameter';
    if (item.key.includes('/OperationDefinition/'))
      return 'operation definition';
    return 'conformance definition';
  }
  return (
    {
      RESOURCE_CONFIG: 'resource configuration',
      OPERATION: 'extended operation',
      BUSINESS_RULE: 'business rule',
      EVENT_TRIGGER: 'event trigger',
      SUBSCRIPTION_TOPIC: 'event topic',
      WORKFLOW_DEFINITION: 'workflow definition',
      WORKFLOW_ASSIGNMENT: 'workflow assignment',
      STORAGE_BINDING: 'data source binding',
      STORAGE_MAPPING: 'data mapping',
      STORAGE_DDL: 'database table definition',
      EMAIL_TEMPLATE: 'email template',
      TERMINOLOGY_CONCEPT: 'terminology concept',
    }[item.type] || humanizeResourceName(item.type.toLowerCase())
  );
};

const changeActionLabel = (
  item: NonNullable<ServiceChangeSet['items']>[number],
) => {
  const operation =
    (
      { CREATE: 'Add', UPDATE: 'Update', DELETE: 'Remove' } as Record<
        string,
        string
      >
    )[item.action] || humanizeResourceName(item.action.toLowerCase());
  return `${operation} ${changeTypeLabel(item)}`;
};

const changeItemName = (
  item: NonNullable<ServiceChangeSet['items']>[number],
) => {
  const key = item.key;
  if (item.type === 'RESOURCE_CONFIG') return humanizeResourceName(key);
  if (item.type === 'BUSINESS_RULE' || item.type === 'EVENT_TRIGGER')
    return humanizeResourceName(key);
  const content =
    item.proposedContent ?? item.promotedContent ?? item.previousContent;
  const definition =
    content && typeof content === 'object'
      ? (content as Record<string, unknown>)
      : {};
  if (item.type === 'CONFORMANCE') {
    if (key.includes('/StructureDefinition/')) {
      const name = definition.title || definition.name;
      if (typeof name === 'string' && name) return name;
    }
    if (key.includes('/SearchParameter/')) {
      const code = definition.code;
      const base = definition.base;
      const resource = Array.isArray(base)
        ? base.find((entry): entry is string => typeof entry === 'string')
        : typeof base === 'string'
          ? base
          : undefined;
      const baseName = resource?.split('/').filter(Boolean).pop();
      if (typeof code === 'string' && code)
        return baseName ? `${humanizeResourceName(baseName)} · ${code}` : code;
    }
    const resourceName = key.match(
      /(?:StructureDefinition|SearchParameter|OperationDefinition)\/([^/?-]+)/,
    )?.[1];
    if (resourceName) return humanizeResourceName(resourceName);
  }
  return safeHttpUrl(key)
    ? key.split('/').filter(Boolean).pop() || key
    : humanizeResourceName(key);
};

export default function ServiceChangeSetWorkspace({
  initialId,
  initialSection = 'overview',
  onBack,
  backLabel = 'Back to Service Assets',
  onOpenSession,
  onSelect,
}: {
  initialId?: string;
  initialSection?: 'overview' | 'test-data' | 'tests' | 'review';
  onBack: () => void;
  backLabel?: string;
  onOpenSession?: (id: string) => void;
  onSelect?: (id: string) => void;
}) {
  const [selectedId, setSelectedId] = useState(initialId || '');
  const [sets, setSets] = useState<ServiceChangeSet[]>([]);
  const [listItems, setListItems] = useState<
    Record<string, ServiceChangeSet['items'] | null>
  >({});
  const [current, setCurrent] = useState<ServiceChangeSet | null>(null);
  const [linkedSession, setLinkedSession] = useState<Awaited<
    ReturnType<typeof getOnboardingSession>
  > | null>(null);
  const [sessionLoadError, setSessionLoadError] = useState(false);
  const [etag, setEtag] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const [reviewQueue, setReviewQueue] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [historyItem, setHistoryItem] = useState<{
    type: string;
    key: string;
  } | null>(null);
  const [showWorkflows, setShowWorkflows] = useState(false);
  const [showOperationGroups, setShowOperationGroups] = useState(false);
  const [showSandboxData, setShowSandboxData] = useState(false);
  const [showConsole, setShowConsole] = useState(false);
  const [showSeeds, setShowSeeds] = useState(false);
  const [showTestManager, setShowTestManager] = useState(false);
  const [sandboxRevision, setSandboxRevision] = useState(0);
  const [workflowId, setWorkflowId] = useState<string | null>(null);
  const [workflowDirty, setWorkflowDirty] = useState(false);
  const [discardTarget, setDiscardTarget] = useState<{
    id: string;
    name: string;
    etag: string;
  } | null>(null);
  const [confirmRetract, setConfirmRetract] = useState(false);
  const [showChangeRequest, setShowChangeRequest] = useState(false);
  const [reviewNote, setReviewNote] = useState('');
  const [reviewItems, setReviewItems] = useState<string[]>([]);
  const [elementRef, setElementRef] = useState('');
  const [pendingWorkflowNavigation, setPendingWorkflowNavigation] = useState<
    (() => void) | null
  >(null);
  const leaveWorkflow = (action: () => void) => {
    if (workflowDirty) setPendingWorkflowNavigation(() => action);
    else action();
  };
  const [sessionNames, setSessionNames] = useState<Record<string, string>>({});
  const [detailSection, setDetailSection] = useState<string>(initialSection);
  const [draftResourceType, setDraftResourceType] = useState<string | null>(
    null,
  );
  const [storageResourceType, setStorageResourceType] = useState<string | null>(
    null,
  );

  useEffect(() => {
    setConfirmRetract(false);
    setStorageResourceType(null);
    setDraftResourceType(null);
    setShowChangeRequest(false);
    setReviewNote('');
    setReviewItems([]);
    setElementRef('');
  }, [selectedId]);

  useEffect(() => {
    let active = true;
    setLinkedSession(null);
    setSessionLoadError(false);
    if (!current?.sessionId) return;
    void getOnboardingSession(current.sessionId)
      .then((session) => {
        if (!active) return;
        if (session.serviceChangeSetId !== current.serviceChangeSetId) {
          setSessionLoadError(true);
          return;
        }
        setLinkedSession(session);
      })
      .catch(() => {
        if (active) setSessionLoadError(true);
      });
    return () => {
      active = false;
    };
  }, [current?.sessionId, current?.serviceChangeSetId]);

  useEffect(() => {
    let active = true;
    void listOnboardingSessions()
      .then((sessions) => {
        if (!active) return;
        setSessionNames((currentNames) => ({
          ...currentNames,
          ...Object.fromEntries(
            sessions.flatMap((session) =>
              session.entityName
                ? [[session.sessionId, session.entityName]]
                : [],
            ),
          ),
        }));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setListItems({});
    const missing = sets.filter(
      (item) => item.items === undefined && (item.itemCount ?? 0) > 0,
    );
    const loadSummaries = async () => {
      for (let index = 0; index < missing.length; index += 5) {
        const batch = await Promise.all(
          missing.slice(index, index + 5).map(async (item) => {
            try {
              const { data } = await getServiceChangeSet(
                item.serviceChangeSetId,
              );
              return [
                item.serviceChangeSetId,
                data.serviceChangeSetId === item.serviceChangeSetId &&
                Array.isArray(data.items)
                  ? data.items
                  : null,
              ] as const;
            } catch {
              return [item.serviceChangeSetId, null] as const;
            }
          }),
        );
        if (!active) return;
        setListItems((current) => ({
          ...current,
          ...Object.fromEntries(batch),
        }));
      }
    };
    void loadSummaries();
    return () => {
      active = false;
    };
  }, [sets]);

  useEffect(() => {
    let active = true;
    const unresolved = sets.flatMap((item) => {
      const sessionId = onboardingSessionId(item.title);
      return sessionId && !sessionNames[sessionId]
        ? [{ sessionId, changeSetId: item.serviceChangeSetId }]
        : [];
    });
    if (!unresolved.length) return;
    void Promise.all(
      unresolved.map(async ({ sessionId, changeSetId }) => {
        try {
          const session = await getOnboardingSession(sessionId);
          if (session.entityName)
            return [sessionId, session.entityName] as const;
        } catch {}
        try {
          const listed = sets.find(
            (item) => item.serviceChangeSetId === changeSetId,
          );
          let items = listed?.items ?? listItems[changeSetId];
          if (items === undefined && (listed?.itemCount ?? 0) > 0) return null;
          if (items === undefined) {
            const { data } = await getServiceChangeSet(changeSetId);
            items =
              data.serviceChangeSetId === changeSetId ? data.items : undefined;
          }
          const resource = items?.find(
            (item) =>
              item.type === 'RESOURCE_CONFIG' && item.action !== 'DELETE',
          )?.key;
          return resource ? ([sessionId, resource] as const) : null;
        } catch {
          return null;
        }
      }),
    ).then((entries) => {
      if (!active) return;
      const names = Object.fromEntries(
        entries.filter(
          (entry): entry is readonly [string, string] => entry !== null,
        ),
      );
      if (Object.keys(names).length)
        setSessionNames((currentNames) => ({ ...currentNames, ...names }));
    });
    return () => {
      active = false;
    };
  }, [sets, sessionNames, listItems]);

  useEffect(() => {
    let active = true;
    setBusy(true);
    setCurrent((previous) =>
      previous?.serviceChangeSetId === selectedId ? previous : null,
    );
    const loading = selectedId
      ? getServiceChangeSet(selectedId).then((result) => {
          if (active) {
            setCurrent(result.data);
            setEtag(result.etag);
          }
        })
      : listServiceChangeSets(reviewQueue ? 'PENDING_REVIEW' : undefined).then(
          (items) => {
            if (active)
              setSets(items.filter((item) => item.status !== 'DISCARDED'));
          },
        );
    void loading
      .catch((failure: unknown) => {
        if (active)
          setError(
            failure instanceof Error
              ? failure.message
              : 'Unable to load onboarding sets.',
          );
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [selectedId, reload, reviewQueue]);

  const runValidation = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await validateServiceChangeSet(selectedId);
      setNotice(
        result.data.valid
          ? 'Readiness check passed.'
          : result.data.problems
              .map((problem) =>
                [problem.item, problem.path, problem.message]
                  .filter(Boolean)
                  .join(': '),
              )
              .join('\n'),
      );
      setReload((value) => value + 1);
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : 'Validation failed.',
      );
    } finally {
      setBusy(false);
    }
  };

  const markStage = async (
    stage: number,
    status: 'DONE' | 'SKIPPED' | 'IN_PROGRESS',
  ) => {
    let summary: string | undefined;
    if (status === 'SKIPPED' && stage === 7) {
      const reason = window.prompt('Reason for skipping tests:');
      if (!reason?.trim()) return;
      summary = reason.trim();
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await markChangeSetStage(selectedId, stage, status, summary);
      setReload((value) => value + 1);
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : 'Unable to update stage.',
      );
    } finally {
      setBusy(false);
    }
  };

  const stageProgress = (stageNumber: number) => (
    <ChangeSetStageProgress
      current={current}
      stageNumber={stageNumber}
      busy={busy}
      onMarkStage={markStage}
    />
  );

  const act = async (
    action: 'promote' | 'submit' | 'approve' | 'reject' | 'retract' | 'discard',
  ) => {
    if (!etag) {
      setError('This onboarding set has no ETag. Reload before continuing.');
      return;
    }
    if (action === 'reject' && !reviewNote.trim()) return;
    if (action === 'discard') {
      if (current) void openDiscard(current);
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await changeSetAction(
        selectedId,
        action,
        etag,
        action === 'reject'
          ? {
              note: reviewNote.trim(),
              ...(reviewItems.length ? { items: reviewItems } : {}),
              ...(elementRef.trim() ? { elementRef: elementRef.trim() } : {}),
            }
          : undefined,
      );
      setNotice(
        `Onboarding set ${action === 'submit' ? 'submitted for review' : action === 'reject' ? 'returned to draft with a change request' : action === 'retract' ? 'retracted and returned to draft' : `${action} completed`}.`,
      );
      setConfirmRetract(false);
      setShowChangeRequest(false);
      setReviewNote('');
      setReviewItems([]);
      setElementRef('');
      setReload((value) => value + 1);
    } catch (failure) {
      if (failure instanceof ChangeSetError && failure.status === 412) {
        setConfirmRetract(false);
        setError(
          'Someone changed this onboarding set. Review the refreshed version before continuing.',
        );
        setReload((value) => value + 1);
      } else if (failure instanceof ChangeSetError)
        setError(
          [
            failure.message,
            ...failure.problems.map((problem) =>
              [problem.item, problem.path, problem.message]
                .filter(Boolean)
                .join(': '),
            ),
          ].join('\n'),
        );
      else
        setError(
          failure instanceof Error
            ? failure.message
            : 'Unable to update the onboarding set.',
        );
    } finally {
      setBusy(false);
    }
  };

  const openDiscard = async (item: ServiceChangeSet) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await getServiceChangeSet(item.serviceChangeSetId);
      if (!result.etag)
        throw new Error(
          'This onboarding set has no ETag. Reload before continuing.',
        );
      if (!result.data.permissions?.canDiscard)
        throw new Error(
          'You do not have permission to discard this onboarding set.',
        );
      if (result.data.title !== item.title) {
        setReload((value) => value + 1);
        throw new Error(
          'The onboarding set name changed. Review the refreshed set before discarding it.',
        );
      }
      setDiscardTarget({
        id: item.serviceChangeSetId,
        name: changeSetTitle(item.title, sessionNames, item.items),
        etag: result.etag,
      });
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Unable to load onboarding set.',
      );
    } finally {
      setBusy(false);
    }
  };

  const discard = async () => {
    if (!discardTarget || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await changeSetAction(discardTarget.id, 'discard', discardTarget.etag);
      setDiscardTarget(null);
      setSelectedId('');
      setNotice(
        'Onboarding set discarded. Its record remains available for history.',
      );
      setReload((value) => value + 1);
    } catch (failure) {
      if (failure instanceof ChangeSetError && failure.status === 412) {
        setDiscardTarget(null);
        setError(
          'Someone changed this onboarding set. Review the refreshed version before continuing.',
        );
        setReload((value) => value + 1);
      } else {
        setError(
          failure instanceof Error
            ? failure.message
            : 'Unable to discard the onboarding set.',
        );
        setDiscardTarget(null);
      }
    } finally {
      setBusy(false);
    }
  };

  const removeItem = async (type: string, key: string) => {
    if (
      !etag ||
      !window.confirm(
        `Remove ${type} ${key} from this onboarding set? A sandbox copy may remain active until it is removed separately or the sandbox is closed.`,
      )
    )
      return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await removeChangeSetItem(selectedId, type, key, etag);
      setNotice('Item removed from the onboarding set.');
      setReload((value) => value + 1);
    } catch (failure) {
      if (failure instanceof ChangeSetError && failure.status === 412) {
        setError(
          'Someone changed this onboarding set. Review the refreshed version before continuing.',
        );
        setReload((value) => value + 1);
      } else
        setError(
          failure instanceof Error
            ? failure.message
            : 'Unable to remove the item.',
        );
    } finally {
      setBusy(false);
    }
  };

  const setItemScope = async (
    type: string,
    key: string,
    scope: 'TENANT' | 'ALL_TENANTS',
  ) => {
    if (!etag) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await setChangeSetItemScope(selectedId, type, key, etag, scope);
      setReload((value) => value + 1);
    } catch (failure) {
      if (failure instanceof ChangeSetError && failure.status === 412) {
        setError(
          'Someone changed this onboarding set. Review the refreshed version before continuing.',
        );
        setReload((value) => value + 1);
      } else
        setError(
          failure instanceof Error
            ? failure.message
            : 'Unable to change item scope.',
        );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <h2 className="text-xl font-semibold">
            {current
              ? changeSetTitle(current.title, sessionNames, current.items)
              : 'Onboarding Sets'}
          </h2>
          {current && (
            <p className="text-sm text-slate-600">
              {changeSetStatusLabel(current.status)} · {current.tenantId} ·{' '}
              {current.createdBy}
              {onboardingSessionId(current.title) && (
                <>
                  {' '}
                  · Session {onboardingSessionId(current.title)?.slice(0, 8)}
                </>
              )}
            </p>
          )}
        </div>
        <button
          type="button"
          className="rounded border border-slate-300 px-3 py-2 text-sm"
          onClick={() => {
            leaveWorkflow(() => (selectedId ? setSelectedId('') : onBack()));
          }}
        >
          {selectedId ? 'Back to onboarding sets' : backLabel}
        </button>
      </header>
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
          className="whitespace-pre-wrap border-l-4 border-cyan-600 bg-cyan-50 p-3 text-sm"
        >
          {notice}
        </p>
      )}
      {busy && (
        <p role="status" className="text-sm text-slate-500">
          Loading...
        </p>
      )}
      {!selectedId && (
        <ChangeSetList
          busy={busy}
          reviewQueue={reviewQueue}
          rows={sets.map((item) => {
            const entries = item.items ?? listItems[item.serviceChangeSetId];
            const summary =
              entries === null
                ? 'Changes unavailable'
                : !entries
                  ? 'Loading changes...'
                  : !entries.length
                    ? 'Change details unavailable'
                    : entries
                        .slice(0, 3)
                        .map(
                          (entry) =>
                            `${changeActionLabel(entry)}: ${storageBindingResource(entry) ? humanizeResourceName(storageBindingResource(entry)!) : changeItemName(entry)}`,
                        )
                        .join(' · ') +
                      (entries.length > 3
                        ? ` · +${entries.length - 3} more`
                        : '');
            return {
              set: item,
              title: changeSetTitle(item.title, sessionNames, item.items),
              updated: formatTimestamp(item.updatedAt || item.createdAt),
              status: changeSetStatusLabel(item.status),
              summary,
            };
          })}
          onQueue={(queue) => {
            setError('');
            setReviewQueue(queue === 'pending-review');
          }}
          onSelect={(id) => {
            setSelectedId(id);
            onSelect?.(id);
          }}
          onDiscard={(item) => void openDiscard(item)}
        />
      )}
      {discardTarget && (
        <ConfirmationDialog
          title="Delete onboarding set?"
          message={`Type "${discardTarget.name}" to discard this onboarding set and remove its sandbox. Its record remains available for history.`}
          requiredText={discardTarget.name}
          confirmLabel="Delete onboarding set"
          tone="danger"
          busy={busy}
          onCancel={() => setDiscardTarget(null)}
          onConfirm={discard}
        />
      )}
      {confirmRetract && (
        <ConfirmationDialog
          title="Retract submission?"
          message="This returns the onboarding set to Draft so the author can make changes and submit it again. The sandbox is preserved."
          confirmLabel="Retract submission"
          busy={busy}
          onCancel={() => setConfirmRetract(false)}
          onConfirm={() => act('retract')}
        />
      )}
      {historyItem && (
        <div>
          <button
            type="button"
            className="mb-3 text-sm text-cyan-800 underline"
            onClick={() => setHistoryItem(null)}
          >
            Back to onboarding set
          </button>
          <ItemHistory
            itemType={historyItem.type}
            itemKey={historyItem.key}
            onOpenChangeSet={(id) => {
              setHistoryItem(null);
              setSelectedId(id);
            }}
          />
        </div>
      )}
      {current && !historyItem && (
        <>
          {current.reviewNote && !current.reviewRounds?.length && (
            <p className="border-l-4 border-amber-500 bg-amber-50 p-3 text-sm">
              Review note: {current.reviewNote}
            </p>
          )}
          {!!current.reviewRounds?.length && (
            <section
              aria-label="Review history"
              className="border-l-4 border-amber-500 bg-amber-50 p-3 text-sm"
            >
              <h3 className="font-semibold">Review history</h3>
              {current.reviewRounds.map((round, index) => (
                <div
                  key={`${round.roundNumber}-${index}`}
                  className="mt-3 whitespace-pre-wrap"
                >
                  <p className="font-medium">
                    Round {round.roundNumber} ·{' '}
                    {round.reviewer || 'Reviewer not recorded'} ·{' '}
                    {formatTimestamp(round.reviewedAt)} ·{' '}
                    {round.resolved ? 'Resolved' : 'Unresolved'}
                  </p>
                  <p>{round.note}</p>
                  {!!round.items?.length && (
                    <p>Items: {round.items.join(', ')}</p>
                  )}
                  {round.elementRef && <p>Element: {round.elementRef}</p>}
                </div>
              ))}
            </section>
          )}
          <nav
            aria-label="Onboarding set sections"
            className="flex flex-wrap gap-x-5 border-b border-slate-200"
          >
            {[
              ['overview', 'Overview'],
              ['resources', 'Resources & Configuration'],
              ['test-data', 'Test data'],
              ['tests', 'Tests'],
              ['automation', 'Workflows & templates'],
              ['review', 'Review'],
            ].map(([section, label]) => (
              <button
                key={section}
                type="button"
                aria-current={detailSection === section ? 'page' : undefined}
                onClick={() => {
                  if (section !== detailSection)
                    leaveWorkflow(() => setDetailSection(section));
                }}
                className={`border-b-2 px-1 py-3 text-sm ${detailSection === section ? 'border-cyan-700 font-semibold text-cyan-900' : 'border-transparent text-slate-600 hover:text-slate-900'}`}
              >
                {label}
              </button>
            ))}
          </nav>
          {detailSection === 'overview' && (
            <ChangeSetOverview
              current={current}
              linkedSession={linkedSession}
              sessionLoadError={sessionLoadError}
              onOpenSession={onOpenSession}
              renderImpact={linkedJson}
            />
          )}
          {detailSection === 'review' && (
            <section
              aria-label="Review and onboarding changes"
              className="space-y-5"
            >
              {stageProgress(8)}
              {current.status === 'PENDING_REVIEW' && (
                <section
                  aria-label="Review eligibility"
                  className="border-l-4 border-cyan-600 bg-cyan-50 p-3 text-sm text-slate-800"
                >
                  <p className="font-medium">
                    {current.permissions?.canApprove === true
                      ? 'Your account can approve this onboarding set.'
                      : current.permissions?.canApprove === false
                        ? 'Your account cannot approve this onboarding set.'
                        : 'Approval permission for your account is unavailable.'}
                  </p>
                  {current.permissions?.canApprove !== true && (
                    <p className="mt-1">
                      Contact your administrator to find an authorized reviewer.
                    </p>
                  )}
                </section>
              )}
              <div className="flex flex-wrap gap-x-6 gap-y-1 border-b border-slate-200 pb-3 text-sm text-slate-600">
                <p>
                  Last updated:{' '}
                  <time>
                    {formatTimestamp(current.updatedAt || current.createdAt)}
                  </time>
                </p>
                <p>
                  Created by: {current.createdBy || 'Not recorded'}
                  {(current.updatedBy || current.lastUpdatedBy) && (
                    <>
                      {' '}
                      · Last updated by:{' '}
                      {current.updatedBy || current.lastUpdatedBy}
                    </>
                  )}
                </p>
              </div>
              <ChangeSetReviewActions
                current={current}
                busy={busy}
                etag={etag}
                onValidate={runValidation}
                onAction={(action) => {
                  if (action === 'reject') setShowChangeRequest(true);
                  else if (action === 'retract') setConfirmRetract(true);
                  else void act(action);
                }}
              />
              {showChangeRequest && current.permissions?.canReject && (
                <ChangeRequestForm
                  note={reviewNote}
                  element={elementRef}
                  selectedItems={reviewItems}
                  items={(current.items || []).map((item) => ({
                    reference: `${item.type}:${item.key}`,
                    label: `${changeActionLabel(item)} · ${changeItemName(item)}`,
                  }))}
                  busy={busy}
                  canSend={!busy && !!etag && !!reviewNote.trim()}
                  onEdit={(intent) => {
                    if (intent.field === 'note') setReviewNote(intent.value);
                    else if (intent.field === 'element')
                      setElementRef(intent.value);
                    else if (intent.field === 'item')
                      setReviewItems((items) =>
                        intent.selected
                          ? [...items, intent.reference]
                          : items.filter((value) => value !== intent.reference),
                      );
                  }}
                  onSend={() => void act('reject')}
                  onCancel={() => setShowChangeRequest(false)}
                />
              )}
              {current.stages?.find((stage) => stage.stage === 8)?.blockers
                ?.length ? (
                <div className="border-l-4 border-amber-500 bg-amber-50 p-3 text-sm text-amber-950">
                  <p>
                    Submit for review becomes available after the Review stage
                    blockers are resolved.
                  </p>
                  {current.stages
                    ?.find((stage) => stage.stage === 8)
                    ?.blockers?.some((blocker) =>
                      /^failing tests:/i.test(blocker),
                    ) && (
                    <p className="mt-2">
                      Review readiness uses recorded automated test results.
                      Manual approval decisions do not change them.{' '}
                      <button
                        type="button"
                        className="font-medium text-cyan-800 underline"
                        onClick={() => setDetailSection('tests')}
                      >
                        View tests
                      </button>
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-sm text-slate-600">
                  Submit for review is available when you have edit/review
                  permission, the onboarding set is saved, and the Review stage
                  has no blockers.
                </p>
              )}
              <div>
                <h3 className="font-semibold">All onboarding changes</h3>
                <p className="mb-3 text-sm text-slate-600">
                  Review every proposed definition and configuration change,
                  including history, live scope, and removal controls.
                </p>
                <div className="divide-y divide-slate-200 border-y border-slate-200">
                  {current.items?.length ? (
                    [...current.items]
                      .sort((first, second) => {
                        const firstTime = changeTimestamp(first);
                        const secondTime = changeTimestamp(second);
                        return (
                          (secondTime ? Date.parse(secondTime) : -Infinity) -
                            (firstTime ? Date.parse(firstTime) : -Infinity) || 0
                        );
                      })
                      .map((item) => (
                        <details
                          key={`${item.type}:${item.key}`}
                          className="py-3"
                        >
                          <summary className="cursor-pointer text-sm">
                            <strong>{changeActionLabel(item)}</strong>
                            {' · '}
                            <span className="text-slate-600">
                              {changeItemName(item)}
                            </span>
                            {' · '}
                            {item.appliesToWhenLive === 'ALL_TENANTS'
                              ? 'All tenants'
                              : 'This tenant'}
                            {' · '}
                            {changeTimestamp(item) ? (
                              <>
                                Drafted{' '}
                                <time dateTime={changeTimestamp(item)}>
                                  {formatTimestamp(changeTimestamp(item))}
                                </time>
                              </>
                            ) : (
                              'Change time unavailable'
                            )}
                          </summary>
                          <p className="mt-2 break-all text-xs text-slate-600">
                            Identifier:{' '}
                            {safeHttpUrl(item.key) ? (
                              <a
                                href={item.key}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-cyan-800 underline underline-offset-2"
                              >
                                {item.key}
                              </a>
                            ) : (
                              item.key
                            )}
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              setHistoryItem({ type: item.type, key: item.key })
                            }
                            className="mt-2 mr-3 text-sm text-cyan-800 underline"
                          >
                            History
                          </button>
                          {current.status === 'DRAFT' &&
                            current.permissions?.canEdit &&
                            ![
                              'RESOURCE_CONFIG',
                              'CONFORMANCE',
                              'OPERATION',
                              'SUBSCRIPTION_TOPIC',
                              'TERMINOLOGY_CONCEPT',
                              'STORAGE_DDL',
                              'STORAGE_MAPPING',
                            ].includes(item.type) && (
                              <label className="mr-3 text-sm">
                                Live scope{' '}
                                <select
                                  value={item.appliesToWhenLive}
                                  disabled={busy || !etag}
                                  onChange={(event) =>
                                    void setItemScope(
                                      item.type,
                                      item.key,
                                      event.target.value as
                                        | 'TENANT'
                                        | 'ALL_TENANTS',
                                    )
                                  }
                                  className="rounded border border-slate-300 p-1"
                                >
                                  <option value="TENANT">This tenant</option>
                                  <option value="ALL_TENANTS">
                                    All tenants (review required)
                                  </option>
                                </select>
                              </label>
                            )}
                          {current.status === 'DRAFT' &&
                            current.permissions?.canEdit && (
                              <button
                                type="button"
                                disabled={busy || !etag}
                                onClick={() =>
                                  void removeItem(item.type, item.key)
                                }
                                className="mt-2 text-sm text-rose-700 underline disabled:opacity-50"
                              >
                                Remove item
                              </button>
                            )}
                          {item.previousContent != null && (
                            <>
                              <p className="mt-2 text-xs font-semibold">
                                Previous
                              </p>
                              <pre className="overflow-auto whitespace-pre-wrap break-words bg-slate-50 p-3 text-xs">
                                {linkedJson(item.previousContent)}
                              </pre>
                            </>
                          )}
                          {(item.proposedContent ?? item.promotedContent) !=
                            null && (
                            <>
                              <p className="mt-2 text-xs font-semibold">
                                {item.promotedContent != null
                                  ? 'Promoted'
                                  : 'Proposed'}
                              </p>
                              <pre className="overflow-auto whitespace-pre-wrap break-words bg-slate-50 p-3 text-xs">
                                {linkedJson(
                                  item.promotedContent ?? item.proposedContent,
                                )}
                              </pre>
                            </>
                          )}
                        </details>
                      ))
                  ) : (
                    <p className="py-4 text-sm text-slate-500">
                      No onboarding changes yet.
                    </p>
                  )}
                </div>
              </div>
            </section>
          )}
          {detailSection === 'resources' && (
            <ChangeSetResources
              current={current}
              draftResourceType={draftResourceType}
              storageResourceType={storageResourceType}
              onSelectDraft={setDraftResourceType}
              onSelectStorage={setStorageResourceType}
              onReview={() => setDetailSection('review')}
              onAutomation={() => setDetailSection('automation')}
              businessLogicProgress={stageProgress(4)}
              eventsProgress={stageProgress(5)}
              onChanged={() => setReload((value) => value + 1)}
            />
          )}
          {detailSection === 'test-data' && (
            <ChangeSetSandboxData
              changeSetId={current.serviceChangeSetId}
              revision={sandboxRevision}
              progress={stageProgress(6)}
              canEdit={Boolean(current.permissions?.canEdit)}
              canOpenSetup={Boolean(
                current.status === 'DRAFT' &&
                current.permissions?.canEdit &&
                current.sessionId &&
                linkedSession &&
                onOpenSession,
              )}
              dataOpen={showSandboxData}
              consoleOpen={showConsole}
              seedsOpen={showSeeds}
              onToggle={(section) => {
                if (section === 'data')
                  setShowSandboxData((visible) => !visible);
                else if (section === 'console')
                  setShowConsole((visible) => !visible);
                else setShowSeeds((visible) => !visible);
              }}
              onOpenSetup={() => {
                if (current.sessionId && onOpenSession)
                  onOpenSession(current.sessionId);
              }}
              onChanged={() => {
                setSandboxRevision((value) => value + 1);
                setEtag(null);
                void getServiceChangeSet(current.serviceChangeSetId)
                  .then((result) => {
                    setCurrent(result.data);
                    setEtag(result.etag);
                  })
                  .catch((failure: unknown) =>
                    setError(
                      failure instanceof Error
                        ? failure.message
                        : 'Unable to refresh the onboarding set.',
                    ),
                  );
              }}
            />
          )}
          {detailSection === 'tests' && (
            <ChangeSetSandboxTests
              changeSetId={current.serviceChangeSetId}
              revision={sandboxRevision}
              progress={stageProgress(7)}
              canEdit={Boolean(current.permissions?.canEdit)}
              maintenanceOpen={showTestManager}
              onToggleMaintenance={() =>
                setShowTestManager((visible) => !visible)
              }
              onCasesChanged={() => {
                setSandboxRevision((value) => value + 1);
                setEtag(null);
                void getServiceChangeSet(current.serviceChangeSetId)
                  .then((result) => {
                    setCurrent(result.data);
                    setEtag(result.etag);
                  })
                  .catch((failure: unknown) =>
                    setError(
                      failure instanceof Error
                        ? failure.message
                        : 'Unable to refresh the onboarding set.',
                    ),
                  );
              }}
              onResultsChanged={() => {
                setEtag(null);
                void getServiceChangeSet(current.serviceChangeSetId)
                  .then((result) => {
                    setCurrent(result.data);
                    setEtag(result.etag);
                  })
                  .catch((failure: unknown) =>
                    setError(
                      failure instanceof Error
                        ? failure.message
                        : 'Unable to refresh the onboarding set.',
                    ),
                  );
              }}
            />
          )}
          {detailSection === 'automation' && (
            <ChangeSetAutomation
              current={current}
              progress={stageProgress(4)}
              operationGroupsOpen={showOperationGroups}
              templatesOpen={showTemplates}
              workflowsOpen={showWorkflows}
              workflowId={workflowId}
              canEditWorkflow={
                current.status === 'DRAFT' &&
                Boolean(current.permissions?.canEdit) &&
                Boolean(
                  current.items?.some(
                    (item) =>
                      item.type === 'WORKFLOW_DEFINITION' &&
                      item.key === workflowId &&
                      item.action === 'CREATE',
                  ),
                )
              }
              onToggle={(section) => {
                if (section === 'operation-groups')
                  setShowOperationGroups((visible) => !visible);
                else if (section === 'templates')
                  setShowTemplates((visible) => !visible);
                else
                  leaveWorkflow(() => {
                    setShowWorkflows((visible) => !visible);
                    setWorkflowId(null);
                  });
              }}
              onOpenWorkflow={(id) => setWorkflowId(id)}
              onBackFromWorkflow={() => setWorkflowId(null)}
              onWorkflowDirty={(dirty) => setWorkflowDirty(dirty)}
              onChanged={() => {
                setEtag(null);
                void getServiceChangeSet(current.serviceChangeSetId)
                  .then((result) => {
                    setCurrent(result.data);
                    setEtag(result.etag);
                  })
                  .catch((failure: unknown) =>
                    setError(
                      failure instanceof Error
                        ? failure.message
                        : 'Unable to refresh the onboarding set.',
                    ),
                  );
              }}
            />
          )}
        </>
      )}
      {pendingWorkflowNavigation && (
        <ConfirmationDialog
          title="Discard unsaved changes?"
          message="Your workflow changes have not been saved to the onboarding set."
          confirmLabel="Discard changes"
          tone="danger"
          onCancel={() => setPendingWorkflowNavigation(null)}
          onConfirm={() => {
            const action = pendingWorkflowNavigation;
            setPendingWorkflowNavigation(null);
            action();
          }}
        />
      )}
    </section>
  );
}
