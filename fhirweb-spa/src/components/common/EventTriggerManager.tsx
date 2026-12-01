import { useEffect, useState } from 'react';
import FhirWriteEditor, { fhirWriteProblems } from './FhirWriteEditor';
import {
  createEventTrigger,
  deleteEventTrigger,
  EventTrigger,
  listEventTriggers,
  listTriggerPersonas,
  listSubscriptionTopics,
  previewEventTrigger,
  type FhirWritePreview,
  replaceEventTrigger,
  saveSubscriptionTopic,
  SubscriptionTopicSummary,
  type TriggerPersona,
  validateSubscriptionTopic,
} from '../../services/configuredAssetsService';

const suppressionOptions = [
  ['PT0S', 'No suppression'],
  ['PT1M', '1 minute'],
  ['PT5M', '5 minutes'],
  ['PT15M', '15 minutes'],
  ['PT30M', '30 minutes'],
  ['PT1H', '1 hour'],
  ['PT6H', '6 hours'],
  ['PT12H', '12 hours'],
  ['P1D', '1 day'],
] as const;

const blank = (resourceType: string): EventTrigger => ({
  triggerId: '',
  topicRef: '',
  resourceType,
  scopeExtractor: 'subject.reference',
  suppressionWindow: 'PT0S',
  consolidate: 'last',
  actionType: 'persona-mission',
  actionConfig: { personaRef: '', goalTemplate: '' },
  enabled: true,
});

const actionText = (trigger: EventTrigger, key: string) =>
  String(trigger.actionConfig[key] ?? '');

export default function EventTriggerManager({
  resourceType,
  changeSetId,
  onChanged,
  canManage = true,
}: {
  resourceType: string;
  changeSetId?: string;
  onChanged: () => void;
  canManage?: boolean;
}) {
  const [triggers, setTriggers] = useState<EventTrigger[]>([]);
  const [topics, setTopics] = useState<SubscriptionTopicSummary[]>([]);
  const [topicError, setTopicError] = useState<string | null>(null);
  const [creatingTopic, setCreatingTopic] = useState(false);
  const [topicId, setTopicId] = useState('');
  const [topicTitle, setTopicTitle] = useState('');
  const [topicDescription, setTopicDescription] = useState('');
  const [topicCondition, setTopicCondition] = useState('');
  const [topicInteractions, setTopicInteractions] = useState<string[]>([
    'create',
  ]);
  const [topicRevision, setTopicRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState<EventTrigger | null | false>(false);
  const [form, setForm] = useState<EventTrigger>(blank(resourceType));
  const [headersText, setHeadersText] = useState('{}');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [personas, setPersonas] = useState<TriggerPersona[]>([]);
  const [personaLoading, setPersonaLoading] = useState(false);
  const [personaError, setPersonaError] = useState<string | null>(null);
  const [personaAttempt, setPersonaAttempt] = useState(0);
  const [previewResourceText, setPreviewResourceText] = useState('');
  const [previewResult, setPreviewResult] = useState<FhirWritePreview | null>(
    null,
  );
  const [previewError, setPreviewError] = useState('');
  const [previewBusy, setPreviewBusy] = useState(false);

  useEffect(() => {
    if (editing === false || form.actionType !== 'persona-mission') return;
    let active = true;
    setPersonaLoading(true);
    setPersonaError(null);
    void listTriggerPersonas()
      .then((items) => {
        if (active) setPersonas(items);
      })
      .catch((failure: unknown) => {
        if (active) {
          setPersonas([]);
          setPersonaError(
            failure instanceof Error
              ? failure.message
              : 'Unable to load personas.',
          );
        }
      })
      .finally(() => {
        if (active) setPersonaLoading(false);
      });
    return () => {
      active = false;
    };
  }, [editing, form.actionType, personaAttempt]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void listEventTriggers(changeSetId)
      .then(
        (items) => {
          if (active) {
            setTriggers(
              items.filter((item) => item.resourceType === resourceType),
            );
            setLoadError(null);
          }
        },
        (failure: unknown) => {
          if (active)
            setLoadError(
              failure instanceof Error
                ? failure.message
                : 'Unable to load event triggers.',
            );
        },
      )
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [resourceType, attempt, changeSetId]);

  useEffect(() => {
    let active = true;
    setTopicError(null);
    void listSubscriptionTopics(changeSetId).then(
      (items) => {
        if (active) setTopics(items);
      },
      (failure: unknown) => {
        if (active) {
          setTopics([]);
          setTopicError(
            failure instanceof Error
              ? failure.message
              : 'Unable to load topics.',
          );
        }
      },
    );
    return () => {
      active = false;
    };
  }, [changeSetId, topicRevision]);

  const saveTopic = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!changeSetId) return;
    setBusy(true);
    setTopicError(null);
    const content = {
      resourceType: 'SubscriptionTopic',
      id: topicId.trim(),
      url: `http://fhir4java.org/SubscriptionTopic/${topicId.trim()}`,
      title: topicTitle.trim(),
      status: 'active',
      ...(topicDescription.trim()
        ? { description: topicDescription.trim() }
        : {}),
      resourceTrigger: [
        {
          resource: resourceType,
          supportedInteraction: topicInteractions,
          ...(topicCondition.trim()
            ? { fhirPathCriteria: topicCondition.trim() }
            : {}),
        },
      ],
    };
    try {
      const validation = await validateSubscriptionTopic(content, changeSetId);
      if (!validation.valid) {
        setTopicError(
          validation.problems
            .map((problem) =>
              [problem.path, problem.message].filter(Boolean).join(': '),
            )
            .join('\n'),
        );
        return;
      }
      await saveSubscriptionTopic(topicId.trim(), content, changeSetId);
      setCreatingTopic(false);
      setTopicRevision((value) => value + 1);
      onChanged();
    } catch (failure) {
      setTopicError(
        failure instanceof Error ? failure.message : 'Unable to save topic.',
      );
    } finally {
      setBusy(false);
    }
  };

  const openEditor = (trigger?: EventTrigger) => {
    const next = trigger
      ? { ...trigger, actionConfig: { ...trigger.actionConfig } }
      : blank(resourceType);
    setEditing(trigger || null);
    setForm(next);
    setHeadersText(JSON.stringify(next.actionConfig.headers || {}, null, 2));
    setPreviewResourceText(JSON.stringify({ resourceType }, null, 2));
    setPreviewResult(null);
    setPreviewError('');
    setError(null);
  };

  const updateAction = (key: string, value: unknown) =>
    setForm((current) => ({
      ...current,
      actionConfig: { ...current.actionConfig, [key]: value },
    }));

  const previewFhirWrite = async () => {
    setPreviewError('');
    setPreviewResult(null);
    let sample: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(previewResourceText);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
        throw new Error('Sample resource must be a JSON object.');
      sample = parsed as Record<string, unknown>;
    } catch (failure) {
      setPreviewError('Sample resource must be valid JSON.');
      return;
    }
    const problems = fhirWriteProblems(form.actionConfig);
    if (problems.length) {
      setPreviewError(problems.join(' '));
      return;
    }
    setPreviewBusy(true);
    try {
      const result = await previewEventTrigger(form, sample);
      setPreviewResult(result);
    } catch (failure) {
      setPreviewError(
        failure instanceof Error
          ? failure.message
          : 'Unable to preview this FHIR write.',
      );
    } finally {
      setPreviewBusy(false);
    }
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (form.actionType === 'fhir-write') {
      const problems = fhirWriteProblems(form.actionConfig);
      if (problems.length) {
        setError(problems.join(' '));
        return;
      }
    }
    if (
      form.actionType === 'persona-mission' &&
      (personaLoading || personaError || !actionText(form, 'personaRef').trim())
    ) {
      setError('Select an available persona before saving the trigger.');
      return;
    }
    setBusy(true);
    setError(null);
    let actionConfig = form.actionConfig;
    if (form.actionType === 'rest-hook') {
      if (
        /\bBearer\s+(?!\$\{ENV_[A-Z0-9_]+\})\S+/i.test(headersText) ||
        /(?:password|secret|api[_-]?key)\s*[:=]\s*(?!\$\{ENV_)[^\s"']+/i.test(
          headersText,
        )
      ) {
        setError(
          'Use ${ENV_VARIABLE_NAME} placeholders for secrets; do not enter literal credentials.',
        );
        setBusy(false);
        return;
      }
      try {
        actionConfig = {
          ...actionConfig,
          headers: JSON.parse(headersText || '{}'),
        };
      } catch {
        setError('Headers must be valid JSON key/value pairs.');
        setBusy(false);
        return;
      }
    }
    try {
      const payload = { ...form, actionConfig };
      if (editing)
        await (changeSetId
          ? replaceEventTrigger(payload, changeSetId)
          : replaceEventTrigger(payload));
      else
        await (changeSetId
          ? createEventTrigger(payload, changeSetId)
          : createEventTrigger(payload));
      setEditing(false);
      setAttempt((value) => value + 1);
      onChanged();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Unable to save event trigger.',
      );
    } finally {
      setBusy(false);
    }
  };

  const remove = async (trigger: EventTrigger) => {
    if (!window.confirm(`Disable event trigger ${trigger.triggerId}?`)) return;
    setBusy(true);
    setError(null);
    try {
      await deleteEventTrigger(trigger.triggerId, changeSetId);
      setAttempt((value) => value + 1);
      onChanged();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Unable to disable event trigger.',
      );
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (trigger: EventTrigger) => {
    setBusy(true);
    setError(null);
    try {
      await replaceEventTrigger(
        { ...trigger, enabled: !trigger.enabled },
        changeSetId,
      );
      setAttempt((value) => value + 1);
      onChanged();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Unable to update event trigger.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-semibold text-slate-900">
          Event Triggers · {resourceType}
        </h3>
        {canManage && (
          <div className="flex gap-2">
            {changeSetId && (
              <button
                type="button"
                onClick={() => {
                  setCreatingTopic(true);
                  setTopicError(null);
                }}
                className="rounded border border-cyan-700 px-3 py-2 text-sm text-cyan-900"
              >
                + New Topic
              </button>
            )}
            <button
              type="button"
              onClick={() => openEditor()}
              className="rounded bg-cyan-800 px-3 py-2 text-sm font-semibold text-white"
            >
              + Add Trigger
            </button>
          </div>
        )}
      </div>
      {creatingTopic && (
        <form
          onSubmit={saveTopic}
          aria-label="New event topic"
          className="mb-4 space-y-3 border border-slate-200 bg-white p-4"
        >
          <h4 className="font-semibold">New event topic</h4>
          <p className="text-sm text-slate-600">
            This topic applies to all tenants and requires admin review before
            it is live.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              Topic ID
              <input
                required
                pattern="(?:[A-Za-z0-9.]|-){1,64}"
                value={topicId}
                onChange={(event) => setTopicId(event.target.value)}
                className="mt-1 block w-full rounded border border-slate-300 p-2"
              />
            </label>
            <label className="text-sm">
              Title
              <input
                required
                value={topicTitle}
                onChange={(event) => setTopicTitle(event.target.value)}
                className="mt-1 block w-full rounded border border-slate-300 p-2"
              />
            </label>
          </div>
          <label className="block text-sm">
            Description
            <input
              value={topicDescription}
              onChange={(event) => setTopicDescription(event.target.value)}
              className="mt-1 block w-full rounded border border-slate-300 p-2"
            />
          </label>
          <fieldset>
            <legend className="text-sm">Interactions on {resourceType}</legend>
            <div className="mt-1 flex gap-4">
              {['create', 'update', 'delete'].map((interaction) => (
                <label key={interaction} className="text-sm">
                  <input
                    type="checkbox"
                    checked={topicInteractions.includes(interaction)}
                    onChange={(event) =>
                      setTopicInteractions((current) =>
                        event.target.checked
                          ? [...current, interaction]
                          : current.filter((value) => value !== interaction),
                      )
                    }
                  />{' '}
                  {interaction}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block text-sm">
            Condition (FHIRPath, optional)
            <input
              value={topicCondition}
              onChange={(event) => setTopicCondition(event.target.value)}
              className="mt-1 block w-full rounded border border-slate-300 p-2 font-mono"
            />
          </label>
          {topicError && (
            <p
              role="alert"
              className="whitespace-pre-wrap text-sm text-rose-700"
            >
              {topicError}
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setCreatingTopic(false)}
              className="rounded border border-slate-300 px-3 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || !topicInteractions.length}
              className="rounded bg-cyan-800 px-3 py-2 text-sm text-white disabled:opacity-50"
            >
              Save topic draft
            </button>
          </div>
        </form>
      )}
      {loadError && (
        <div
          role="alert"
          className="mb-3 border-l-4 border-rose-400 bg-rose-50 p-3 text-sm text-rose-800"
        >
          {loadError}{' '}
          <button
            type="button"
            onClick={() => setAttempt((value) => value + 1)}
            className="underline"
          >
            Retry
          </button>
        </div>
      )}
      {error && !editing && (
        <p role="alert" className="mb-3 text-sm text-rose-700">
          {error}
        </p>
      )}
      {loading ? (
        <p role="status" className="py-6 text-sm text-slate-500">
          Loading event triggers…
        </p>
      ) : !loadError && !triggers.length ? (
        <p className="py-6 text-sm text-slate-500">
          No event triggers are configured for {resourceType}.
        </p>
      ) : (
        !loadError && (
          <div className="overflow-x-auto border-y border-slate-200">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  {['Topic', 'Action type', 'Status', 'Actions'].map(
                    (label) => (
                      <th key={label} className="px-3 py-2">
                        {label}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {triggers.map((trigger) => (
                  <tr
                    key={trigger.triggerId}
                    className="border-t border-slate-100"
                  >
                    <td className="px-3 py-3">
                      <p className="font-medium text-slate-900">
                        {trigger.topicRef}
                      </p>
                      <p className="text-xs text-slate-500">
                        {trigger.triggerId} · suppression{' '}
                        {suppressionOptions.find(
                          ([code]) =>
                            code === (trigger.suppressionWindow || 'PT0S'),
                        )?.[1] || trigger.suppressionWindow}
                      </p>
                    </td>
                    <td className="px-3 py-3">{trigger.actionType}</td>
                    <td className="px-3 py-3">
                      <button
                        type="button"
                        disabled={!canManage || busy}
                        onClick={() => void toggle(trigger)}
                        className={`text-xs font-semibold ${trigger.enabled ? 'text-emerald-700' : 'text-slate-500'}`}
                      >
                        {trigger.enabled ? '● Active' : '○ Disabled'}
                      </button>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex gap-3 text-xs">
                        {canManage ? (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditor(trigger)}
                              className="text-cyan-800 underline"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void remove(trigger)}
                              className="text-rose-700 underline"
                            >
                              Disable
                            </button>
                          </>
                        ) : (
                          <span className="text-slate-400">Read only</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
      {editing !== false && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 p-0 sm:items-center sm:p-5">
          <form
            onSubmit={save}
            aria-label={editing ? 'Edit event trigger' : 'Add event trigger'}
            className="max-h-[92vh] w-full max-w-2xl overflow-auto bg-white p-5 shadow-xl sm:rounded-lg"
          >
            <div className="mb-4 flex items-center justify-between">
              <h4 className="text-lg font-semibold">
                {editing ? 'Edit' : 'Add'} Event Trigger
              </h4>
              <button
                type="button"
                aria-label="Close trigger editor"
                onClick={() => setEditing(false)}
                className="rounded p-2 text-slate-500"
              >
                ×
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-medium">
                Trigger ID
                <input
                  required
                  disabled={Boolean(editing)}
                  value={form.triggerId}
                  onChange={(event) =>
                    setForm({ ...form, triggerId: event.target.value })
                  }
                  className="mt-1 block w-full rounded border border-slate-300 px-3 py-2 disabled:bg-slate-100"
                />
              </label>
              <label className="text-sm font-medium">
                Topic
                <select
                  required
                  value={form.topicRef}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      topicRef: event.target.value,
                    })
                  }
                  className="mt-1 block w-full rounded border border-slate-300 px-3 py-2"
                >
                  <option value="">Select a topic</option>
                  {form.topicRef &&
                    !topics.some((topic) => topic.id === form.topicRef) && (
                      <option value={form.topicRef}>{form.topicRef}</option>
                    )}
                  {topics
                    .filter(
                      (topic) =>
                        topic.status === 'active' &&
                        topic.changeStatus !== 'DELETED',
                    )
                    .sort(
                      (first, second) =>
                        Number(
                          Boolean(
                            second.resourceTrigger?.some(
                              (trigger) => trigger.resource === resourceType,
                            ),
                          ),
                        ) -
                        Number(
                          Boolean(
                            first.resourceTrigger?.some(
                              (trigger) => trigger.resource === resourceType,
                            ),
                          ),
                        ),
                    )
                    .map((topic) => (
                      <option key={topic.id} value={topic.id}>
                        {topic.title || topic.id}
                        {topic.changeStatus === 'NEW' ? ' · Draft' : ''}
                        {topic.description ? ` · ${topic.description}` : ''}
                      </option>
                    ))}
                </select>
                {topicError && (
                  <span
                    role="alert"
                    className="mt-1 block text-xs text-rose-700"
                  >
                    {topicError}
                  </span>
                )}
              </label>
              <label className="text-sm font-medium">
                Resource type
                <input
                  value={form.resourceType}
                  readOnly
                  className="mt-1 block w-full rounded border border-slate-300 bg-slate-100 px-3 py-2"
                />
              </label>
              <label className="text-sm font-medium">
                Scope extractor
                <input
                  value={form.scopeExtractor}
                  onChange={(event) =>
                    setForm({ ...form, scopeExtractor: event.target.value })
                  }
                  placeholder="subject.reference"
                  className="mt-1 block w-full rounded border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </label>
              <label className="text-sm font-medium">
                Trigger condition (FHIRPath, optional)
                <input
                  value={form.condition || ''}
                  onChange={(event) =>
                    setForm({ ...form, condition: event.target.value })
                  }
                  placeholder="status = 'completed'"
                  className="mt-1 block w-full rounded border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </label>
              <label className="text-sm font-medium">
                Action type
                <select
                  value={form.actionType}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      actionType: event.target
                        .value as EventTrigger['actionType'],
                      actionConfig:
                        event.target.value === 'rest-hook'
                          ? {
                              url: '',
                              method: 'POST',
                              headers: {},
                              payloadTemplate: '',
                            }
                          : event.target.value === 'email'
                            ? {
                                toStatic: '',
                                subject: '',
                                bodyTemplate: '',
                                cc: [],
                              }
                            : event.target.value === 'fhir-write'
                              ? {
                                  resourceType: '',
                                  operation: 'create',
                                  mapping: [],
                                }
                              : { personaRef: '', goalTemplate: '' },
                    })
                  }
                  className="mt-1 block w-full rounded border border-slate-300 px-3 py-2"
                >
                  <option value="rest-hook">Call external API</option>
                  <option value="persona-mission">Trigger AI persona</option>
                  <option value="email">Send email</option>
                  <option value="fhir-write">Write FHIR resource</option>
                </select>
              </label>
              <label className="text-sm font-medium">
                Suppression window
                <select
                  value={
                    suppressionOptions.some(
                      ([code]) => code === form.suppressionWindow,
                    )
                      ? form.suppressionWindow
                      : 'custom'
                  }
                  onChange={(event) =>
                    setForm({
                      ...form,
                      suppressionWindow:
                        event.target.value === 'custom'
                          ? ''
                          : event.target.value,
                    })
                  }
                  className="mt-1 block w-full rounded border border-slate-300 px-3 py-2"
                >
                  {suppressionOptions.map(([code, description]) => (
                    <option key={code} value={code}>
                      {description}
                    </option>
                  ))}
                  <option value="custom">Custom duration</option>
                </select>
              </label>
              {!suppressionOptions.some(
                ([code]) => code === form.suppressionWindow,
              ) && (
                <label className="text-sm font-medium">
                  Custom suppression duration (ISO 8601)
                  <input
                    required
                    value={form.suppressionWindow}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        suppressionWindow: event.target.value,
                      })
                    }
                    placeholder="PT2H"
                    className="mt-1 block w-full rounded border border-slate-300 px-3 py-2"
                  />
                </label>
              )}
              <label className="text-sm font-medium">
                Consolidate
                <select
                  value={form.consolidate}
                  onChange={(event) =>
                    setForm({ ...form, consolidate: event.target.value })
                  }
                  className="mt-1 block w-full rounded border border-slate-300 px-3 py-2"
                >
                  <option value="first">First event</option>
                  <option value="last">Latest event</option>
                </select>
              </label>
            </div>
            {form.actionType === 'fhir-write' && (
              <div className="space-y-4">
                <FhirWriteEditor
                  value={form.actionConfig}
                  onChange={(actionConfig) => {
                    setPreviewResult(null);
                    setForm((current) => ({ ...current, actionConfig }));
                  }}
                />
                <section
                  aria-label="FHIR write preview"
                  className="space-y-2 border-t border-slate-200 pt-3"
                >
                  <div>
                    <h4 className="font-semibold">Try it · dry run</h4>
                    <p className="text-xs text-slate-600">
                      Maps the sample resource only. This endpoint does not
                      execute the FHIR write.
                    </p>
                  </div>
                  <label className="block text-sm">
                    Sample triggering resource (JSON)
                    <textarea
                      aria-label="Sample triggering resource"
                      rows={6}
                      value={previewResourceText}
                      onChange={(event) =>
                        setPreviewResourceText(event.target.value)
                      }
                      className="mt-1 block w-full rounded border border-slate-300 p-2 font-mono text-xs"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={previewBusy || busy}
                    onClick={() => void previewFhirWrite()}
                    className="rounded border border-cyan-700 px-3 py-2 text-sm text-cyan-900 disabled:opacity-50"
                  >
                    {previewBusy ? 'Previewing…' : 'Preview mapped write'}
                  </button>
                  {previewError && (
                    <p role="alert" className="text-sm text-rose-700">
                      {previewError}
                    </p>
                  )}
                  {previewResult && (
                    <div
                      role="status"
                      className="space-y-1 border-l-4 border-cyan-600 bg-cyan-50 p-3 text-sm"
                    >
                      <p>
                        <strong>Target:</strong>{' '}
                        {previewResult.targetType ||
                          actionText(form, 'resourceType')}{' '}
                        ·{' '}
                        {previewResult.operation ||
                          actionText(form, 'operation')}
                      </p>
                      <pre className="overflow-auto whitespace-pre-wrap break-words text-xs">
                        {JSON.stringify(previewResult.body, null, 2)}
                      </pre>
                    </div>
                  )}
                </section>
              </div>
            )}
            {form.actionType === 'rest-hook' && (
              <div className="mt-4 space-y-3">
                <label className="block text-sm font-medium">
                  Endpoint URL
                  <input
                    required
                    type="url"
                    value={actionText(form, 'url')}
                    onChange={(event) =>
                      updateAction('url', event.target.value)
                    }
                    className="mt-1 block w-full rounded border border-slate-300 px-3 py-2"
                  />
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-sm font-medium">
                    Method
                    <select
                      value={actionText(form, 'method') || 'POST'}
                      onChange={(event) =>
                        updateAction('method', event.target.value)
                      }
                      className="mt-1 block w-full rounded border border-slate-300 px-3 py-2"
                    >
                      {['GET', 'POST', 'PUT'].map((method) => (
                        <option key={method}>{method}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-sm font-medium">
                    Payload template
                    <input
                      value={actionText(form, 'payloadTemplate')}
                      onChange={(event) =>
                        updateAction('payloadTemplate', event.target.value)
                      }
                      className="mt-1 block w-full rounded border border-slate-300 px-3 py-2"
                    />
                  </label>
                </div>
                <label className="block text-sm font-medium">
                  Headers (JSON)
                  <textarea
                    value={headersText}
                    onChange={(event) => setHeadersText(event.target.value)}
                    rows={3}
                    className="mt-1 block w-full rounded border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                </label>
                <p className="border-l-4 border-amber-400 bg-amber-50 p-2 text-xs text-amber-900">
                  Store secrets as environment variables, for example ${'{'}
                  ENV_API_KEY{'}'}. Never paste tokens directly.
                </p>
              </div>
            )}
            {form.actionType === 'persona-mission' && (
              <div className="mt-4 space-y-3">
                <label className="block text-sm font-medium">
                  Persona ID
                  <select
                    required
                    value={actionText(form, 'personaRef')}
                    onChange={(event) =>
                      updateAction('personaRef', event.target.value)
                    }
                    disabled={personaLoading || !!personaError}
                    className="mt-1 block w-full rounded border border-slate-300 px-3 py-2"
                  >
                    <option value="">
                      {personaLoading
                        ? 'Loading personas...'
                        : 'Select persona'}
                    </option>
                    {actionText(form, 'personaRef') &&
                      !personas.some(
                        (persona) =>
                          persona.id === actionText(form, 'personaRef'),
                      ) && (
                        <option value={actionText(form, 'personaRef')}>
                          {actionText(form, 'personaRef')} (unavailable)
                        </option>
                      )}
                    {personas.map((persona) => (
                      <option key={persona.id} value={persona.id}>
                        {persona.name || persona.id}
                      </option>
                    ))}
                  </select>
                </label>
                {personaError && (
                  <p role="alert" className="text-sm text-rose-700">
                    Unable to load personas: {personaError}{' '}
                    <button
                      type="button"
                      className="text-cyan-800 underline"
                      onClick={() => setPersonaAttempt((value) => value + 1)}
                    >
                      Retry
                    </button>
                  </p>
                )}
                {!personaLoading && !personaError && personas.length === 0 && (
                  <p className="text-sm text-slate-600">
                    No personas available.
                  </p>
                )}
                <label className="block text-sm font-medium">
                  Goal template
                  <textarea
                    required
                    value={actionText(form, 'goalTemplate')}
                    onChange={(event) =>
                      updateAction('goalTemplate', event.target.value)
                    }
                    placeholder="Review {{scopeRef}} triggered by {{topicId}}"
                    rows={3}
                    className="mt-1 block w-full rounded border border-slate-300 px-3 py-2"
                  />
                </label>
              </div>
            )}
            {form.actionType === 'email' && (
              <div className="mt-4 space-y-3">
                <label className="block text-sm font-medium">
                  To
                  <input
                    required
                    value={actionText(form, 'toStatic')}
                    onChange={(event) =>
                      updateAction('toStatic', event.target.value)
                    }
                    placeholder="address@example.com or resource template"
                    className="mt-1 block w-full rounded border border-slate-300 px-3 py-2"
                  />
                </label>
                <label className="block text-sm font-medium">
                  Subject
                  <input
                    required
                    value={actionText(form, 'subject')}
                    onChange={(event) =>
                      updateAction('subject', event.target.value)
                    }
                    className="mt-1 block w-full rounded border border-slate-300 px-3 py-2"
                  />
                </label>
                <label className="block text-sm font-medium">
                  Body template ID
                  <input
                    required
                    value={actionText(form, 'bodyTemplate')}
                    onChange={(event) =>
                      updateAction('bodyTemplate', event.target.value)
                    }
                    className="mt-1 block w-full rounded border border-slate-300 px-3 py-2"
                  />
                </label>
                <label className="block text-sm font-medium">
                  CC addresses
                  <input
                    value={
                      Array.isArray(form.actionConfig.cc)
                        ? form.actionConfig.cc.join(', ')
                        : ''
                    }
                    onChange={(event) =>
                      updateAction(
                        'cc',
                        event.target.value
                          .split(',')
                          .map((item) => item.trim())
                          .filter(Boolean),
                      )
                    }
                    className="mt-1 block w-full rounded border border-slate-300 px-3 py-2"
                  />
                </label>
              </div>
            )}
            {error && (
              <p role="alert" className="mt-3 text-sm text-rose-700">
                {error}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded border border-slate-300 px-3 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                disabled={busy}
                className="rounded bg-cyan-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                {busy ? 'Saving…' : 'Save Trigger'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
