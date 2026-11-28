import { useEffect, useState } from 'react';
import SandboxTestsPanel from './SandboxTestsPanel';
import EmailTemplateManager from './EmailTemplateManager';
import ItemHistory from './ItemHistory';
import WorkflowsList from './WorkflowsList';
import WorkflowDefinitionEditor from './WorkflowDefinitionEditor';
import ConfirmationDialog from './ConfirmationDialog';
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
import {
  changeSetAction,
  createServiceChangeSet,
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
  onBack,
}: {
  initialId?: string;
  onBack: () => void;
}) {
  const [selectedId, setSelectedId] = useState(initialId || '');
  const [sets, setSets] = useState<ServiceChangeSet[]>([]);
  const [current, setCurrent] = useState<ServiceChangeSet | null>(null);
  const [sessionStages, setSessionStages] = useState<
    NonNullable<Awaited<ReturnType<typeof getOnboardingSession>>['stages']>
  >([]);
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
  const [showSandboxData, setShowSandboxData] = useState(false);
  const [showConsole, setShowConsole] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [showSeeds, setShowSeeds] = useState(false);
  const [showTestManager, setShowTestManager] = useState(false);
  const [sandboxRevision, setSandboxRevision] = useState(0);
  const [workflowId, setWorkflowId] = useState<string | null>(null);
  const [workflowDirty, setWorkflowDirty] = useState(false);
  const [pendingWorkflowNavigation, setPendingWorkflowNavigation] = useState<
    (() => void) | null
  >(null);
  const leaveWorkflow = (action: () => void) => {
    if (workflowDirty) setPendingWorkflowNavigation(() => action);
    else action();
  };
  const [sessionNames, setSessionNames] = useState<Record<string, string>>({});
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [detailSection, setDetailSection] = useState('overview');
  const [draftResourceType, setDraftResourceType] = useState<string | null>(
    null,
  );

  const resourceConfigItems =
    current?.items?.filter(
      (item) => item.type === 'RESOURCE_CONFIG' && item.action !== 'DELETE',
    ) || [];
  const itemContent = (item: NonNullable<ServiceChangeSet['items']>[number]) =>
    item.proposedContent ?? item.promotedContent ?? item.previousContent;
  const contentTargetsResource = (
    item: NonNullable<ServiceChangeSet['items']>[number],
    resourceType: string,
  ) => {
    const content = itemContent(item);
    const value =
      content && typeof content === 'object'
        ? (content as Record<string, unknown>)
        : {};
    const names = [
      item.key,
      value.resourceType,
      value.type,
      value.name,
      value.base,
    ].flatMap((entry) =>
      Array.isArray(entry) ? entry : entry === undefined ? [] : [entry],
    );
    return names.some(
      (entry) =>
        typeof entry === 'string' &&
        (entry === resourceType ||
          entry.endsWith(`/StructureDefinition/${resourceType}`) ||
          entry.endsWith(`/SearchParameter/${resourceType}`) ||
          entry.includes(`/SearchParameter/${resourceType}-`) ||
          entry.includes(`/${resourceType}-`)),
    );
  };
  const sessionStage = (stage: number) =>
    sessionStages.find((entry) => entry.stage === stage);
  const setStage = (stage: number) =>
    current?.stages?.find((entry) => entry.stage === stage);
  const hasModelDraftEvidence =
    resourceConfigItems.length > 0 &&
    resourceConfigItems.every((resource) =>
      current?.items?.some(
        (item) =>
          item.type === 'CONFORMANCE' &&
          item.key.includes('/StructureDefinition/') &&
          contentTargetsResource(item, resource.key),
      ),
    );
  const hasApiDraftEvidence =
    resourceConfigItems.length > 0 &&
    resourceConfigItems.every((resource) =>
      current?.items?.some(
        (item) =>
          (item.type === 'OPERATION' ||
            (item.type === 'CONFORMANCE' &&
              item.key.includes('/SearchParameter/'))) &&
          contentTargetsResource(item, resource.key),
      ),
    );
  const displayStages = stageDefinitions.map(({ stage }) => {
    const savedStage = setStage(stage) || sessionStage(stage);
    const evidenceComplete =
      (stage === 1 && hasModelDraftEvidence) ||
      (stage === 2 && hasApiDraftEvidence);
    if (evidenceComplete && savedStage?.status !== 'SKIPPED')
      return {
        ...savedStage,
        stage,
        name:
          savedStage?.name ||
          stageDefinitions.find((definition) => definition.stage === stage)
            ?.name ||
          '',
        status: 'DONE',
        summary:
          stage === 1
            ? 'Resource configurations and StructureDefinitions are present in this onboarding set.'
            : 'Search parameters or operations are present for each drafted resource.',
      };
    return savedStage;
  });
  const activeStage = displayStages
    .filter((stage) => stage?.status === 'IN_PROGRESS')
    .sort((left, right) => (right?.stage || 0) - (left?.stage || 0))[0];
  const nextStage = displayStages
    .filter((stage) => stage?.status === 'NOT_STARTED')
    .sort((left, right) => (left?.stage || 0) - (right?.stage || 0))[0];
  const currentStage = activeStage || nextStage;
  const unreportedStageNames = stageDefinitions
    .filter(
      ({ stage }) => !displayStages.some((entry) => entry?.stage === stage),
    )
    .map(({ name }) => name);

  useEffect(() => {
    let active = true;
    void listOnboardingSessions()
      .then((sessions) => {
        if (!active) return;
        setSessionNames(
          Object.fromEntries(
            sessions.flatMap((session) =>
              session.entityName
                ? [[session.sessionId, session.entityName]]
                : [],
            ),
          ),
        );
      })
      .catch(() => {
        if (active) setSessionNames({});
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const unresolved = sets.flatMap((item) => {
      const sessionId = onboardingSessionId(item.title);
      return sessionId && !sessionNames[sessionId] ? [sessionId] : [];
    });
    if (!unresolved.length) return;
    void Promise.all(
      [...new Set(unresolved)].map(async (sessionId) => {
        try {
          const session = await getOnboardingSession(sessionId);
          return session.entityName
            ? ([sessionId, session.entityName] as const)
            : null;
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
  }, [sets, sessionNames]);

  useEffect(() => {
    let active = true;
    const sessionId = current ? onboardingSessionId(current.title) : undefined;
    setSessionStages([]);
    if (!sessionId) return;
    void getOnboardingSession(sessionId)
      .then((session) => {
        if (active) setSessionStages(session.stages || []);
      })
      .catch(() => {
        if (active) setSessionStages([]);
      });
    return () => {
      active = false;
    };
  }, [current?.serviceChangeSetId, current?.title]);

  useEffect(() => {
    let active = true;
    setBusy(true);
    setCurrent(null);
    const loading = selectedId
      ? getServiceChangeSet(selectedId).then((result) => {
          if (active) {
            setCurrent(result.data);
            setEtag(result.etag);
          }
        })
      : listServiceChangeSets(reviewQueue ? 'PENDING_REVIEW' : undefined).then(
          (items) => {
            if (active) setSets(items);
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

  const act = async (
    action: 'promote' | 'submit' | 'approve' | 'reject' | 'discard',
  ) => {
    if (!etag) {
      setError('This onboarding set has no ETag. Reload before continuing.');
      return;
    }
    const note =
      action === 'reject' ? window.prompt('Reason for rejection:') : null;
    if (action === 'reject' && !note?.trim()) return;
    if (
      action === 'discard' &&
      !window.confirm('Discard this onboarding set and remove its sandbox?')
    )
      return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await changeSetAction(
        selectedId,
        action,
        etag,
        note ? { note } : undefined,
      );
      setNotice(
        `Onboarding set ${action === 'submit' ? 'submitted for review' : `${action} completed`}.`,
      );
      setReload((value) => value + 1);
    } catch (failure) {
      if (failure instanceof ChangeSetError && failure.status === 412) {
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
          {selectedId ? 'Back to onboarding sets' : 'Back to Data Assets'}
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
            role="group"
            aria-label="Onboarding set lists"
            className="flex shrink-0 gap-2"
          >
            <button
              type="button"
              aria-pressed={!reviewQueue}
              onClick={() => {
                setError('');
                setReviewQueue(false);
              }}
              className="rounded border border-slate-300 px-3 py-2 text-sm"
            >
              Onboarding Sets
            </button>
            <button
              type="button"
              aria-pressed={reviewQueue}
              onClick={() => {
                setError('');
                setReviewQueue(true);
              }}
              className="rounded border border-slate-300 px-3 py-2 text-sm"
            >
              Pending review
            </button>
          </div>
          {!reviewQueue && !showCreateForm && (
            <button
              type="button"
              onClick={() => setShowCreateForm(true)}
              className="rounded bg-cyan-800 px-3 py-2 text-sm font-medium text-white"
            >
              New Onboarding Set
            </button>
          )}
        </div>
      )}
      {!selectedId && !reviewQueue && showCreateForm && (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!newTitle.trim() || busy) return;
            setBusy(true);
            setError('');
            void createServiceChangeSet(newTitle.trim())
              .then(({ data }) => {
                if (!data.serviceChangeSetId)
                  throw new Error(
                    'The server did not return an onboarding set ID.',
                  );
                setNewTitle('');
                setShowCreateForm(false);
                setSelectedId(data.serviceChangeSetId);
              })
              .catch((failure: unknown) =>
                setError(
                  failure instanceof Error
                    ? failure.message
                    : 'Unable to create onboarding set.',
                ),
              )
              .finally(() => setBusy(false));
          }}
        >
          <label className="text-sm">
            Onboarding Set title
            <input
              required
              value={newTitle}
              onChange={(event) => setNewTitle(event.target.value)}
              className="mt-1 block rounded border border-slate-300 p-2"
            />
          </label>
          <button
            type="submit"
            disabled={busy || !newTitle.trim()}
            className="rounded bg-cyan-800 px-3 py-2 text-sm text-white disabled:opacity-50"
          >
            Create Onboarding Set
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setShowCreateForm(false);
              setNewTitle('');
            }}
            className="rounded border border-slate-300 px-3 py-2 text-sm"
          >
            Cancel
          </button>
        </form>
      )}
      {!selectedId && !busy && (
        <div className="divide-y divide-slate-200 border-y border-slate-200">
          {sets.length ? (
            sets.map((item) => (
              <button
                key={item.serviceChangeSetId}
                type="button"
                onClick={() => setSelectedId(item.serviceChangeSetId)}
                className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-2 px-2 py-3 text-left hover:bg-slate-50"
              >
                <span className="min-w-0 flex-1 font-medium">
                  {changeSetTitle(item.title, sessionNames, item.items)}
                  <span className="mt-1 block text-xs font-normal text-slate-600">
                    Updated {formatTimestamp(item.updatedAt || item.createdAt)}
                    {' · '}Updated by{' '}
                    {item.updatedBy || item.lastUpdatedBy || 'Not recorded'}
                  </span>
                </span>
                <span className="shrink-0 text-sm text-slate-600">
                  {changeSetStatusLabel(item.status)} · {item.itemCount ?? 0}{' '}
                  {item.itemCount === 1 ? 'item' : 'items'}
                </span>
              </button>
            ))
          ) : (
            <p className="py-5 text-sm text-slate-500">No onboarding sets.</p>
          )}
        </div>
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
          {current.reviewNote && (
            <p className="border-l-4 border-amber-500 bg-amber-50 p-3 text-sm">
              Review note: {current.reviewNote}
            </p>
          )}
          {currentStage && (
            <p
              role="status"
              className="border-l-4 border-cyan-700 bg-cyan-50 px-3 py-2 text-sm font-medium text-cyan-950"
            >
              Current stage: {currentStage.stage} of 8 ·{' '}
              {currentStage.name ||
                stageDefinitions.find(
                  (stage) => stage.stage === currentStage.stage,
                )?.name}
            </p>
          )}
          <ol
            aria-label="Onboarding set stages"
            className="grid grid-cols-2 gap-2 border-y border-slate-200 py-3 sm:grid-cols-4 xl:grid-cols-8"
          >
            {stageDefinitions.map(({ stage: stageNumber, name }) => {
              const stage = displayStages.find(
                (entry) => entry?.stage === stageNumber,
              );
              const stageLabel = stageStatusLabel(stage?.status);
              const tone =
                stage?.status === 'DONE'
                  ? 'border-emerald-600 bg-emerald-50'
                  : stage?.status === 'IN_PROGRESS'
                    ? 'border-amber-500 bg-amber-50'
                    : stage?.status === 'SKIPPED'
                      ? 'border-slate-400 bg-slate-50'
                      : 'border-slate-200 bg-white';
              return (
                <li
                  key={stageNumber}
                  className={`min-w-0 border-l-4 px-2 py-2 text-xs ${tone}`}
                  title={(stage?.blockers || []).join('\n')}
                >
                  <strong className="block break-words">
                    {stageNumber}. {stage?.name || name}
                  </strong>
                  <span className="mt-1 block text-slate-700">
                    {stageLabel}
                  </span>
                  {stage?.summary && (
                    <span className="mt-1 block break-words text-slate-600">
                      {stage.summary}
                    </span>
                  )}
                  {stage?.blockers
                    ?.filter(
                      (blocker) =>
                        !stage.summary?.includes(
                          blocker.replace(/^failing tests:\s*/i, ''),
                        ),
                    )
                    .map((blocker) => (
                      <span
                        key={blocker}
                        className="mt-1 block break-words text-amber-800"
                      >
                        {blocker}
                      </span>
                    ))}
                  {stage &&
                    current.status === 'DRAFT' &&
                    current.permissions?.canEdit &&
                    [4, 5, 6, 7].includes(stageNumber) && (
                      <div className="mt-2 flex flex-wrap gap-x-2 gap-y-1">
                        {stage.status === 'DONE' ||
                        stage.status === 'SKIPPED' ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void markStage(stageNumber, 'IN_PROGRESS')
                            }
                            className="text-cyan-800 underline"
                          >
                            Reopen stage
                          </button>
                        ) : (
                          <>
                            {[4, 5].includes(stageNumber) && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void markStage(stageNumber, 'DONE')
                                }
                                className="text-cyan-800 underline"
                              >
                                Mark complete
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void markStage(stageNumber, 'SKIPPED')
                              }
                              className="text-cyan-800 underline"
                            >
                              Skip stage
                            </button>
                          </>
                        )}
                      </div>
                    )}
                </li>
              );
            })}
          </ol>
          {unreportedStageNames.length > 0 && (
            <p className="text-xs text-slate-600">
              Progress for {unreportedStageNames.join(', ')} is not available in
              this onboarding set yet.
            </p>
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
                  {!current.items?.some(
                    (item) => item.type === 'RESOURCE_CONFIG',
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
                  ['promote', 'submit', 'approve', 'reject', 'discard'] as const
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
                      onClick={() => void act(action)}
                      className={`rounded border px-3 py-2 text-sm disabled:opacity-50 ${action === 'discard' ? 'ml-auto border-rose-700 text-rose-800' : 'border-cyan-700 text-cyan-900'}`}
                    >
                      {action === 'submit'
                        ? 'Submit for review'
                        : action === 'discard'
                          ? 'Discard onboarding set'
                          : action === 'promote'
                            ? 'Promote to live'
                            : action[0].toUpperCase() + action.slice(1)}
                    </button>
                  ))}
              </div>
              {current.stages?.find((stage) => stage.stage === 8)?.blockers
                ?.length ? (
                <p className="border-l-4 border-amber-500 bg-amber-50 p-3 text-sm text-amber-950">
                  Submit for review becomes available after the Review stage
                  blockers are resolved. See the stage summary above for the
                  current blockers.
                </p>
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
                    current.items.map((item) => (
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
              {draftResourceType ? (
                current.status === 'DRAFT' && current.permissions?.canEdit ? (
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
                    onBack={() => setDraftResourceType(null)}
                    onOpenChangeSet={() => setDetailSection('review')}
                  />
                ) : (
                  <p role="status">This draft is not editable.</p>
                )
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
                    {!current.items?.some(
                      (item) => item.type === 'RESOURCE_CONFIG',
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
              <div className="border-t border-slate-200 pt-4">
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
                {showTestManager && (
                  <div className="mt-3">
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
                  </div>
                )}
              </div>
            </section>
          )}
          {detailSection === 'automation' && (
            <section aria-label="Workflows and templates" className="space-y-5">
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
