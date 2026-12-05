import { useEffect, useState } from 'react';
import AiBrandIcon from './AiBrandIcon';
import SandboxTestsPanel from './SandboxTestsPanel';
import EmailTemplateManager from './EmailTemplateManager';
import ItemHistory from './ItemHistory';
import WorkflowsList from './WorkflowsList';
import WorkflowDefinitionEditor from './WorkflowDefinitionEditor';
import OperationGroupsManager from './OperationGroupsManager';
import ConfirmationDialog from './ConfirmationDialog';
import OnboardingResourceProgress from './OnboardingResourceProgress';
import SandboxDataBrowser from './SandboxDataBrowser';
import SandboxRequestConsole from './SandboxRequestConsole';
import SandboxSeedManager from './SandboxSeedManager';
import SandboxTestCaseManager from './SandboxTestCaseManager';
import {
  ConfiguredAsset,
  getOnboardingSession,
  listOnboardingSessions,
} from '../../services/configuredAssetsService';
import DraftAssetDetail from './DraftAssetDetail';
import DataSourcePanel from './DataSourcePanel';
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

const onboardingSessionId = (title: string) =>
  title.match(/^Onboarding session\s+([0-9a-f-]{36})$/i)?.[1];

const humanizeResourceName = (name: string) =>
  name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ');

const storageBindingResource = (
  item: NonNullable<ServiceChangeSet['items']>[number],
) =>
  item.type === 'STORAGE_BINDING' && item.action !== 'DELETE'
    ? item.key.match(/^(?:tenant:[^:]+|platform):([A-Za-z][A-Za-z0-9]*)$/)?.[1]
    : undefined;

const stageDefinitions = [
  { stage: 1, name: 'Model' },
  { stage: 2, name: 'APIs' },
  { stage: 3, name: 'Data sources' },
  { stage: 4, name: 'Business logic' },
  { stage: 5, name: 'Events' },
  { stage: 6, name: 'Test data' },
  { stage: 7, name: 'Test' },
  { stage: 8, name: 'Review & promote' },
];

const stageStatusLabel = (status?: string) => {
  if (!status) return 'Progress unavailable';
  return (
    {
      DONE: 'Complete',
      IN_PROGRESS: 'In progress',
      NOT_STARTED: 'Not started',
      SKIPPED: 'Skipped',
    }[status] || humanizeResourceName(status.toLowerCase())
  );
};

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
}: {
  initialId?: string;
  initialSection?: 'overview' | 'test-data' | 'tests' | 'review';
  onBack: () => void;
  backLabel?: string;
  onOpenSession?: (id: string) => void;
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

  const stageProgress = (stageNumber: number) => {
    const stage = current?.stages?.find((entry) => entry.stage === stageNumber);
    const name = stageDefinitions.find(
      (entry) => entry.stage === stageNumber,
    )?.name;
    const editable =
      current?.status === 'DRAFT' && current.permissions?.canEdit;
    return (
      <section
        aria-label={`${name} onboarding set progress`}
        className="border-l-4 border-slate-200 bg-slate-50 p-3 text-sm"
      >
        <h3 className="font-semibold">{name} · entire onboarding set</h3>
        <p>{stageStatusLabel(stage?.status)}</p>
        {stage?.summary && <p className="mt-1 break-words">{stage.summary}</p>}
        {stage?.blockers
          ?.filter(
            (blocker) =>
              !stage.summary?.includes(
                blocker.replace(/^failing tests:\s*/i, ''),
              ),
          )
          .map((blocker) => (
            <p key={blocker} className="mt-1 break-words text-amber-800">
              {stageNumber === 6 &&
              /^load test data \(seed_sandbox or \$seed\), or skip the stage$/i.test(
                blocker.trim(),
              )
                ? 'Load test data for this onboarding set, or skip this stage.'
                : blocker}
            </p>
          ))}
        {stage && editable && stageNumber >= 4 && stageNumber <= 7 && (
          <div className="mt-2 flex flex-wrap gap-3">
            {stage.status === 'DONE' || stage.status === 'SKIPPED' ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void markStage(stageNumber, 'IN_PROGRESS')}
                className="text-cyan-800 underline disabled:opacity-50"
              >
                Reopen {name?.toLowerCase()} for onboarding set
              </button>
            ) : (
              <>
                {stageNumber <= 5 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void markStage(stageNumber, 'DONE')}
                    className="text-cyan-800 underline disabled:opacity-50"
                  >
                    Mark {name?.toLowerCase()} complete for onboarding set
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void markStage(stageNumber, 'SKIPPED')}
                  className="text-cyan-800 underline disabled:opacity-50"
                >
                  Skip {name?.toLowerCase()} for onboarding set
                </button>
              </>
            )}
          </div>
        )}
      </section>
    );
  };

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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Onboarding set lists"
            className="flex max-w-full gap-4 border-b border-slate-200"
            onKeyDown={(event) => {
              if (
                !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)
              )
                return;
              event.preventDefault();
              const tabs =
                event.currentTarget.querySelectorAll<HTMLButtonElement>(
                  '[role="tab"]',
                );
              const nextTab =
                tabs[
                  event.key === 'Home'
                    ? 0
                    : event.key === 'End'
                      ? 1
                      : reviewQueue
                        ? 0
                        : 1
                ];
              nextTab?.focus();
              nextTab?.click();
            }}
          >
            <button
              type="button"
              role="tab"
              id="onboarding-sets-tab"
              aria-controls="onboarding-sets-panel"
              aria-selected={!reviewQueue}
              tabIndex={!reviewQueue ? 0 : -1}
              onClick={() => {
                setError('');
                setReviewQueue(false);
              }}
              className={`border-b-2 px-1 py-3 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-700 ${!reviewQueue ? 'border-cyan-600 text-cyan-800' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
            >
              Onboarding Sets
            </button>
            <button
              type="button"
              role="tab"
              id="pending-review-tab"
              aria-controls="onboarding-sets-panel"
              aria-selected={reviewQueue}
              tabIndex={reviewQueue ? 0 : -1}
              onClick={() => {
                setError('');
                setReviewQueue(true);
              }}
              className={`border-b-2 px-1 py-3 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-700 ${reviewQueue ? 'border-cyan-600 text-cyan-800' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
            >
              Pending review
            </button>
          </div>
        </div>
      )}
      {!selectedId && !busy && (
        <div
          role="tabpanel"
          id="onboarding-sets-panel"
          aria-labelledby={
            reviewQueue ? 'pending-review-tab' : 'onboarding-sets-tab'
          }
          className="divide-y divide-slate-200 border-y border-slate-200"
        >
          {sets.length ? (
            sets.map((item) => (
              <div
                key={item.serviceChangeSetId}
                className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 px-2 py-3 hover:bg-slate-50"
              >
                <button
                  type="button"
                  onClick={() => setSelectedId(item.serviceChangeSetId)}
                  className="min-w-0 flex-1 text-left font-medium"
                >
                  {changeSetTitle(item.title, sessionNames, item.items)}
                  <span className="mt-1 block text-xs font-normal text-slate-600">
                    Updated {formatTimestamp(item.updatedAt || item.createdAt)}
                    {' · '}Updated by{' '}
                    {item.updatedBy || item.lastUpdatedBy || 'Not recorded'}
                    {' · '}Created by {item.createdBy || 'Not recorded'}
                  </span>
                  {(item.itemCount ?? item.items?.length ?? 0) > 0 && (
                    <span className="mt-1 block text-xs font-normal text-slate-700">
                      {(() => {
                        const entries =
                          item.items ?? listItems[item.serviceChangeSetId];
                        if (entries === null) return 'Changes unavailable';
                        if (!entries) return 'Loading changes...';
                        if (!entries.length)
                          return 'Change details unavailable';
                        return (
                          entries
                            .slice(0, 3)
                            .map(
                              (entry) =>
                                `${changeActionLabel(entry)}: ${storageBindingResource(entry) ? humanizeResourceName(storageBindingResource(entry)!) : changeItemName(entry)}`,
                            )
                            .join(' · ') +
                          (entries.length > 3
                            ? ` · +${entries.length - 3} more`
                            : '')
                        );
                      })()}
                    </span>
                  )}
                </button>
                <span className="shrink-0 text-sm text-slate-600">
                  {changeSetStatusLabel(item.status)} · {item.itemCount ?? 0}{' '}
                  {item.itemCount === 1 ? 'item' : 'items'}
                </span>
                {item.permissions?.canDiscard && (
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`Delete ${changeSetTitle(item.title, sessionNames, item.items)}`}
                    onClick={() => void openDiscard(item)}
                    className="rounded border border-rose-700 px-3 py-1 text-sm text-rose-800 disabled:opacity-50"
                  >
                    Delete
                  </button>
                )}
              </div>
            ))
          ) : (
            <p className="py-5 text-sm text-slate-500">No onboarding sets.</p>
          )}
        </div>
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
            <section aria-label="Onboarding set overview" className="space-y-3">
              <section
                aria-label="AI-assisted setup"
                className="space-y-2 border-b border-slate-200 pb-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold">AI-assisted setup</h3>
                  {current.sessionId && linkedSession && onOpenSession && (
                    <button
                      type="button"
                      className="inline-flex items-center gap-2 rounded border border-cyan-700 px-2 py-1 text-sm font-medium text-cyan-800 hover:bg-cyan-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-700"
                      onClick={() => onOpenSession(current.sessionId!)}
                    >
                      <AiBrandIcon />
                      <span>View/Resume Onboarding Setup</span>
                    </button>
                  )}
                </div>
                {!current.sessionId ? (
                  <p className="text-sm text-slate-600">No linked AI setup.</p>
                ) : sessionLoadError ? (
                  <p className="text-sm text-amber-800">
                    Linked setup unavailable or associated with another
                    onboarding set.
                  </p>
                ) : !linkedSession ? (
                  <p className="text-sm text-slate-600">
                    Loading linked setup...
                  </p>
                ) : (
                  <div className="grid gap-2 text-sm sm:grid-cols-3">
                    {[1, 2, 3].map((number) => {
                      const stage = linkedSession.stages?.find(
                        (item) => item.stage === number,
                      );
                      const phaseStatus =
                        linkedSession.phaseStatus?.[String(number)];
                      const phaseComplete =
                        typeof phaseStatus === 'string' &&
                        /^(complete|completed|done)$/i.test(phaseStatus.trim());
                      const showPhaseCompletion =
                        phaseComplete && stage?.status !== 'DONE';
                      return (
                        <div key={number}>
                          <span className="font-medium">
                            {stageDefinitions[number - 1].name}
                          </span>
                          <p className="text-slate-600">
                            {showPhaseCompletion
                              ? `AI phase: Complete${stage?.status ? ` · recorded stage: ${stageStatusLabel(stage.status)}` : ''}`
                              : stageStatusLabel(stage?.status)}
                            {stage?.summary ? ` · ${stage.summary}` : ''}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
              <OnboardingResourceProgress
                changeSetId={current.serviceChangeSetId}
                items={current.items || []}
                sessionStages={linkedSession?.stages}
              />
              <section aria-label="Resources in this onboarding set">
                <h3 className="font-semibold">Resources</h3>
                <ul className="divide-y divide-slate-200 border-y border-slate-200">
                  {current.items
                    ?.filter((item) => item.type === 'RESOURCE_CONFIG')
                    .map((item) => (
                      <li
                        key={item.key}
                        className="flex flex-wrap justify-between gap-2 py-2 text-sm"
                      >
                        <span className="font-medium">
                          {humanizeResourceName(item.key)}
                        </span>
                        <span className="text-slate-600">
                          Custom FHIR resource
                        </span>
                      </li>
                    ))}
                  {current.items
                    ?.map(storageBindingResource)
                    .filter(
                      (resource): resource is string =>
                        !!resource &&
                        !current.items?.some(
                          (item) =>
                            item.type === 'RESOURCE_CONFIG' &&
                            item.key === resource,
                        ),
                    )
                    .filter(
                      (resource, index, resources) =>
                        resources.indexOf(resource) === index,
                    )
                    .map((resource) => (
                      <li
                        key={resource}
                        className="flex flex-wrap justify-between gap-2 py-2 text-sm"
                      >
                        <span className="font-medium">
                          {humanizeResourceName(resource)}
                        </span>
                        <span className="text-slate-600">
                          Existing resource · Data source change
                        </span>
                      </li>
                    ))}
                  {!current.items?.some(
                    (item) =>
                      item.type === 'RESOURCE_CONFIG' ||
                      !!storageBindingResource(item),
                  ) && (
                    <li className="py-2 text-sm text-slate-600">
                      No custom resources in this onboarding set.
                    </li>
                  )}
                </ul>
              </section>
              <div>
                <h3 className="font-semibold">Promotion impact</h3>
                <p className="text-sm text-slate-600">
                  These summaries describe changes that would take effect in the
                  live catalog if this onboarding set is promoted.
                </p>
              </div>
              {!current.impact &&
                !current.storageImpact &&
                !current.mappingImpact &&
                !current.ddlImpact && (
                  <p className="text-sm text-slate-600">
                    No promotion impact summary is available yet.
                  </p>
                )}
              {[
                ['Configuration impact', current.impact],
                ['Storage impact', current.storageImpact],
                ['Mapping impact', current.mappingImpact],
                ['Table impact', current.ddlImpact],
              ].map(([label, content]) =>
                content ? (
                  <details key={String(label)}>
                    <summary className="font-medium">{String(label)}</summary>
                    <pre className="overflow-auto whitespace-pre-wrap break-words bg-slate-50 p-3 text-xs">
                      {linkedJson(content)}
                    </pre>
                  </details>
                ) : null,
              )}
            </section>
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
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runValidation()}
                  className="rounded border border-slate-300 px-3 py-2 text-sm"
                >
                  Check readiness
                </button>
                {(
                  [
                    'promote',
                    'submit',
                    'approve',
                    'reject',
                    'retract',
                    'discard',
                  ] as const
                )
                  .filter(
                    (action) =>
                      current.permissions?.[
                        `can${action[0].toUpperCase()}${action.slice(1)}` as keyof ServiceChangeSet['permissions']
                      ],
                  )
                  .map((action) => (
                    <button
                      key={action}
                      type="button"
                      disabled={
                        busy ||
                        !etag ||
                        (['promote', 'submit', 'approve'].includes(action) &&
                          Boolean(
                            current.stages?.find((stage) => stage.stage === 8)
                              ?.blockers?.length,
                          ))
                      }
                      onClick={() => {
                        if (action === 'reject') setShowChangeRequest(true);
                        else if (action === 'retract') setConfirmRetract(true);
                        else void act(action);
                      }}
                      className={`rounded border px-3 py-2 text-sm disabled:opacity-50 ${action === 'discard' ? 'ml-auto border-rose-700 text-rose-800' : 'border-cyan-700 text-cyan-900'}`}
                    >
                      {action === 'submit'
                        ? 'Submit for review'
                        : action === 'reject'
                          ? 'Request changes'
                          : action === 'retract'
                            ? 'Retract submission'
                            : action === 'discard'
                              ? 'Discard onboarding set'
                              : action === 'promote'
                                ? 'Promote to live'
                                : action[0].toUpperCase() + action.slice(1)}
                    </button>
                  ))}
              </div>
              {showChangeRequest && current.permissions?.canReject && (
                <form
                  aria-label="Request changes"
                  className="space-y-3 border border-slate-300 p-4"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void act('reject');
                  }}
                >
                  <p className="text-sm">
                    The onboarding set will return to Draft for the author to
                    update and resubmit.
                  </p>
                  <label className="block text-sm font-medium">
                    Requested changes
                    <textarea
                      required
                      value={reviewNote}
                      onChange={(event) => setReviewNote(event.target.value)}
                      className="mt-1 block w-full rounded border border-slate-300 p-2"
                      rows={4}
                    />
                  </label>
                  {!!current.items?.length && (
                    <fieldset className="space-y-1 text-sm">
                      <legend className="font-medium">
                        Related items (optional)
                      </legend>
                      {current.items.map((item) => {
                        const reference = `${item.type}:${item.key}`;
                        return (
                          <label
                            key={reference}
                            className="flex items-start gap-2"
                          >
                            <input
                              type="checkbox"
                              checked={reviewItems.includes(reference)}
                              onChange={(event) =>
                                setReviewItems((items) =>
                                  event.target.checked
                                    ? [...items, reference]
                                    : items.filter(
                                        (value) => value !== reference,
                                      ),
                                )
                              }
                            />
                            <span>
                              {changeActionLabel(item)} · {changeItemName(item)}
                            </span>
                          </label>
                        );
                      })}
                    </fieldset>
                  )}
                  <label className="block text-sm font-medium">
                    Element reference (optional)
                    <input
                      value={elementRef}
                      onChange={(event) => setElementRef(event.target.value)}
                      className="mt-1 block w-full rounded border border-slate-300 p-2"
                    />
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={busy || !etag || !reviewNote.trim()}
                      className="rounded border border-cyan-700 px-3 py-2 text-sm text-cyan-900 disabled:opacity-50"
                    >
                      Send request
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setShowChangeRequest(false)}
                      className="rounded border border-slate-300 px-3 py-2 text-sm"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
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
            <section
              aria-label="Resources and configuration"
              className="space-y-3"
            >
              {storageResourceType ? (
                <section
                  aria-label={`${storageResourceType} data source`}
                  className="space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold">
                      {storageResourceType} · Data source change
                    </h3>
                    <button
                      type="button"
                      className="text-cyan-800 underline"
                      onClick={() => setStorageResourceType(null)}
                    >
                      Back to affected resources
                    </button>
                  </div>
                  <DataSourcePanel
                    resourceType={storageResourceType}
                    changeSetId={current.serviceChangeSetId}
                    readOnly={
                      current.status !== 'DRAFT' ||
                      current.permissions?.canEdit !== true
                    }
                  />
                </section>
              ) : draftResourceType ? (
                <DraftAssetDetail
                  asset={
                    {
                      resourceType: draftResourceType,
                      status: 'DRAFT',
                      serviceChangeSetId: current.serviceChangeSetId,
                      authoringSource: 'portal',
                      enabled: true,
                      fhirVersions: ['R5'],
                      businessRuleCount: 0,
                      workflowName: null,
                    } satisfies ConfiguredAsset
                  }
                  changeSetId={current.serviceChangeSetId}
                  readOnly={
                    current.status !== 'DRAFT' ||
                    current.permissions?.canEdit !== true
                  }
                  onBack={() => setDraftResourceType(null)}
                  onOpenChangeSet={() => setDetailSection('review')}
                  onOpenWorkflows={() => setDetailSection('automation')}
                  businessLogicProgress={stageProgress(4)}
                  eventsProgress={stageProgress(5)}
                  onConfigurationChanged={() => setReload((value) => value + 1)}
                />
              ) : (
                <>
                  <h3 className="font-semibold">
                    Resources in this onboarding set
                  </h3>
                  <p className="text-sm text-slate-600">
                    Select a resource to review its definition, APIs, search
                    parameters, rules, workflow, events, and data source.
                  </p>
                  <div className="divide-y divide-slate-200 border-y border-slate-200">
                    {current.items
                      ?.filter((item) => item.type === 'RESOURCE_CONFIG')
                      .map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => setDraftResourceType(item.key)}
                          className="flex w-full flex-wrap items-center justify-between gap-2 py-3 text-left text-sm hover:bg-slate-50"
                        >
                          <span className="font-semibold text-cyan-900">
                            {humanizeResourceName(item.key)}
                          </span>
                          <span className="text-slate-600">
                            View resource configuration
                          </span>
                        </button>
                      ))}
                    {current.items
                      ?.map(storageBindingResource)
                      .filter(
                        (resource): resource is string =>
                          !!resource &&
                          !current.items?.some(
                            (item) =>
                              item.type === 'RESOURCE_CONFIG' &&
                              item.key === resource,
                          ),
                      )
                      .filter(
                        (resource, index, resources) =>
                          resources.indexOf(resource) === index,
                      )
                      .map((resource) => (
                        <button
                          key={resource}
                          type="button"
                          onClick={() => setStorageResourceType(resource)}
                          className="flex w-full flex-wrap items-center justify-between gap-2 py-3 text-left text-sm hover:bg-slate-50"
                        >
                          <span className="font-semibold text-cyan-900">
                            {humanizeResourceName(resource)}
                          </span>
                          <span className="text-slate-600">
                            Existing resource · Data source change
                          </span>
                        </button>
                      ))}
                    {!current.items?.some(
                      (item) =>
                        item.type === 'RESOURCE_CONFIG' ||
                        !!storageBindingResource(item),
                    ) && (
                      <p className="py-4 text-sm text-slate-600">
                        No resource configurations in this onboarding set.
                      </p>
                    )}
                  </div>
                </>
              )}
            </section>
          )}
          {detailSection === 'test-data' && (
            <section aria-label="Sandbox test data" className="space-y-5">
              {stageProgress(6)}
              {current.status === 'DRAFT' &&
                current.permissions?.canEdit &&
                current.sessionId &&
                linkedSession &&
                onOpenSession && (
                  <button
                    type="button"
                    onClick={() => onOpenSession(current.sessionId!)}
                    className="rounded border border-cyan-700 px-3 py-2 text-sm text-cyan-900"
                  >
                    Open AI setup
                  </button>
                )}
              <div className="border-t border-slate-200 pt-4">
                <button
                  type="button"
                  aria-expanded={showSandboxData}
                  onClick={() => setShowSandboxData((visible) => !visible)}
                  className="text-sm font-semibold text-cyan-800 underline"
                >
                  {showSandboxData ? 'Hide sandbox data' : 'Sandbox data'}
                </button>
                {showSandboxData && (
                  <div className="mt-3">
                    <SandboxDataBrowser
                      key={`${current.serviceChangeSetId}:${sandboxRevision}`}
                      changeSetId={current.serviceChangeSetId}
                    />
                  </div>
                )}
              </div>
              <div className="border-t border-slate-200 pt-4">
                <button
                  type="button"
                  aria-expanded={showConsole}
                  onClick={() => setShowConsole((visible) => !visible)}
                  className="text-sm font-semibold text-cyan-800 underline"
                >
                  {showConsole ? 'Hide request console' : 'Request console'}
                </button>
                {showConsole && (
                  <SandboxRequestConsole
                    changeSetId={current.serviceChangeSetId}
                    canEdit={Boolean(current.permissions?.canEdit)}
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
              </div>
              <div className="border-t border-slate-200 pt-4">
                <button
                  type="button"
                  aria-expanded={showSeeds}
                  onClick={() => setShowSeeds((visible) => !visible)}
                  className="text-sm font-semibold text-cyan-800 underline"
                >
                  {showSeeds ? 'Hide seed management' : 'Manage seeds'}
                </button>
                {showSeeds && (
                  <div className="mt-3">
                    <SandboxSeedManager
                      changeSetId={current.serviceChangeSetId}
                      canEdit={Boolean(current.permissions?.canEdit)}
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
                  </div>
                )}
              </div>
            </section>
          )}
          {detailSection === 'tests' && (
            <section aria-label="Sandbox tests" className="space-y-5">
              {stageProgress(7)}
              <div className="flex justify-end border-b border-slate-200 pb-3">
                <button
                  type="button"
                  aria-expanded={showTestManager}
                  onClick={() => setShowTestManager((visible) => !visible)}
                  className="text-sm font-semibold text-cyan-800 underline"
                >
                  {showTestManager
                    ? 'Hide test maintenance'
                    : 'Manage test cases'}
                </button>
              </div>
              {showTestManager && (
                <SandboxTestCaseManager
                  changeSetId={current.serviceChangeSetId}
                  canEdit={Boolean(current.permissions?.canEdit)}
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
              <SandboxTestsPanel
                key={`${current.serviceChangeSetId}:${sandboxRevision}`}
                changeSetId={current.serviceChangeSetId}
                canEdit={Boolean(current.permissions?.canEdit)}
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
            </section>
          )}
          {detailSection === 'automation' && (
            <section aria-label="Workflows and templates" className="space-y-5">
              {stageProgress(4)}
              <div className="border-t border-slate-200 pt-4">
                <button
                  type="button"
                  aria-expanded={showOperationGroups}
                  onClick={() => setShowOperationGroups((visible) => !visible)}
                  className="text-sm font-semibold text-cyan-800 underline"
                >
                  {showOperationGroups
                    ? 'Hide operation groups'
                    : 'Operation groups'}
                </button>
                {showOperationGroups && (
                  <div className="mt-3">
                    <OperationGroupsManager />
                  </div>
                )}
              </div>
              <div className="border-t border-slate-200 pt-4">
                <button
                  type="button"
                  aria-expanded={showTemplates}
                  onClick={() => setShowTemplates((visible) => !visible)}
                  className="text-sm font-semibold text-cyan-800 underline"
                >
                  {showTemplates ? 'Hide email templates' : 'Email templates'}
                </button>
                {showTemplates && (
                  <EmailTemplateManager
                    changeSetId={current.serviceChangeSetId}
                    items={current.items || []}
                    canEdit={Boolean(current.permissions?.canEdit)}
                    allowPlatformOverride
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
              </div>
              <div className="border-t border-slate-200 pt-4">
                <button
                  type="button"
                  aria-expanded={showWorkflows}
                  onClick={() => {
                    leaveWorkflow(() => {
                      setShowWorkflows((visible) => !visible);
                      setWorkflowId(null);
                    });
                  }}
                  className="text-sm font-semibold text-cyan-800 underline"
                >
                  {showWorkflows ? 'Hide workflows' : 'Workflows'}
                </button>
                {showWorkflows && (
                  <div className="mt-3">
                    {workflowId ? (
                      <WorkflowDefinitionEditor
                        changeSetId={current.serviceChangeSetId}
                        workflowId={workflowId}
                        onDirtyChange={setWorkflowDirty}
                        canEdit={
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
                        onBack={() => setWorkflowId(null)}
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
                    ) : (
                      <WorkflowsList
                        changeSetId={current.serviceChangeSetId}
                        items={current.items || []}
                        onOpenWorkflow={setWorkflowId}
                      />
                    )}
                  </div>
                )}
              </div>
            </section>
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
