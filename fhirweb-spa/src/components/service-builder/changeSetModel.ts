import type {
  ChangeSetItem,
  ServiceChangeSet,
} from '../../services/serviceChangeSetService';

export const humanizeResourceName = (name: string) =>
  name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ');
export const storageBindingResource = (item: ChangeSetItem) =>
  item.type === 'STORAGE_BINDING' && item.action !== 'DELETE'
    ? item.key.match(/^(?:tenant:[^:]+|platform):([A-Za-z][A-Za-z0-9]*)$/)?.[1]
    : undefined;

export const onboardingSessionId = (title: string) =>
  title.match(/^Onboarding session\s+([0-9a-f-]{36})$/i)?.[1];

export const changeSetStatusLabel = (status: string) =>
  status
    .toLowerCase()
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

export const safeHttpUrl = (value: string) => {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? value : null;
  } catch {
    return null;
  }
};

export type LinkedJsonPart = string | { href: string; text: string };

export const linkedJsonParts = (value: unknown): LinkedJsonPart[] => {
  const json = JSON.stringify(value, null, 2) ?? String(value);
  return json
    .split(/(https?:\/\/[^\s"<>]+)/gi)
    .map((part) =>
      /^https?:\/\//i.test(part) && safeHttpUrl(part)
        ? { href: part, text: part }
        : part,
    );
};

export const changeSetTitle = (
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

export const formatTimestamp = (value?: string | null) => {
  if (!value) return 'Not available';
  const timestamp = new Date(value);
  return Number.isNaN(timestamp.getTime())
    ? 'Not available'
    : timestamp.toLocaleString();
};

export const changeTimestamp = (item: ChangeSetItem) =>
  item.changedAt && !Number.isNaN(Date.parse(item.changedAt))
    ? item.changedAt
    : undefined;

export const changeTypeLabel = (item: ChangeSetItem) => {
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

export const changeActionLabel = (item: ChangeSetItem) => {
  const operation =
    (
      { CREATE: 'Add', UPDATE: 'Update', DELETE: 'Remove' } as Record<
        string,
        string
      >
    )[item.action] || humanizeResourceName(item.action.toLowerCase());
  return `${operation} ${changeTypeLabel(item)}`;
};

export const changeItemName = (item: ChangeSetItem) => {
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

export const stageDefinitions = [
  { stage: 1, name: 'Model' },
  { stage: 2, name: 'APIs' },
  { stage: 3, name: 'Data sources' },
  { stage: 4, name: 'Business logic' },
  { stage: 5, name: 'Events' },
  { stage: 6, name: 'Test data' },
  { stage: 7, name: 'Test' },
  { stage: 8, name: 'Review & promote' },
];
export const stageStatusLabel = (status?: string) => {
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
export type StageStatus = 'DONE' | 'SKIPPED' | 'IN_PROGRESS';
