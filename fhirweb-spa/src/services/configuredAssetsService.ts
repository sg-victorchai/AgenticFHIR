import { getAuthenticatedHeaders } from './auth/oidc';

export interface ConfiguredAsset {
  resourceType: string;
  status?: 'LIVE' | 'DRAFT';
  serviceChangeSetId?: string;
  authoringSource: string;
  enabled: boolean;
  fhirVersions: string[];
  businessRuleCount: number;
  workflowName: string | null;
}

export interface ConfiguredAssetDetail extends ConfiguredAsset {
  interactions: Record<string, boolean>;
  profileUrls: string[];
  eventTriggerCount: number;
  nlSearchSynonyms: string[];
  embeddingEnabled: boolean;
  embeddingModel?: string;
  storageDesign?: StorageDesign | null;
}

export interface StorageDesign {
  branch?: 'A1' | 'A2' | 'B1' | 'B2' | string | null;
  artifactsGenerated?: boolean;
  configuredAt?: string | null;
  sessionId?: string | null;
  artifacts?: Array<{ fileName?: string; filename?: string; type?: string }>;
}

export interface StorageArtifact {
  fileName: string;
  content: string;
}

export interface DataSourceSetting {
  kind: 'INTERNAL' | 'REGISTERED';
  scope: 'INTERNAL' | 'PLATFORM' | 'TENANT_OVERRIDE';
  providerId?: string;
  status: 'LIVE' | 'DRAFT';
  schema?: { name?: string; type?: string };
  availableSchemas?: Array<{ name: string; label: string; category: string }>;
  platformSetting?: { providerId?: string };
  mapping?: {
    status?: string;
    origin?: string;
    mappedFields?: number;
    totalFields?: number;
    problems?: string[];
  } | null;
}

export interface DataSource {
  identifier: string;
  type: string;
  description?: string;
  hasStaging?: boolean;
  platformDatabase?: boolean;
  reachable?: { production?: boolean; staging?: boolean };
}

export interface DataSourceTestResult {
  environment: string;
  reachable: boolean;
  latencyMs?: number;
  sample?: unknown[];
  problems?: string[];
}

export interface WorkflowAction {
  actionId: string;
  actionType?: string;
  label?: string;
  requiredRole?: string[];
  toStage?: string;
  guard?: string | string[];
  prerequisite?: WorkflowPrerequisite[];
  conditionalToStage?: WorkflowConditionalRoute[];
  relatedWrites?: WorkflowRelatedWrite[];
  fhirMutation?: WorkflowMutation[];
  navigationKey?: string;
  [key: string]: unknown;
}

export interface WorkflowPrerequisite {
  label?: string;
  description?: string;
  checkQuery?: string;
  minCount?: number;
  onViolation?: string;
  navigationKey?: string;
  profileUrl?: string;
  resourceTemplate?: string;
}

export interface WorkflowMutation {
  sequenceNumber?: number;
  mutationType?: string;
  expression?: string;
}

export interface WorkflowConditionalRoute {
  conditionQuery?: string;
  toStage: string;
  fhirMutation?: WorkflowMutation[];
  relatedWrites?: WorkflowRelatedWrite[];
}

export interface WorkflowRelatedWrite {
  resourceType: string;
  operation: string;
  matchOn?: string;
  operationScope?: 'type' | 'instance' | 'system';
  instanceId?: string | { source?: string; value?: string };
  mapping?: Array<{ target: string; source?: string; value?: unknown }>;
}

export interface WorkflowApprovalConfig {
  assignedTo?: string;
  group?: string;
  toStage?: string;
  rejectStage?: string;
  deadlineDuration?: string;
  onDeadline?: 'escalate' | 'auto-reject' | 'notify-only' | string;
  escalateTo?: string;
}

export interface WorkflowStage {
  stageId: string;
  label?: string;
  actor?: string;
  optional?: boolean;
  description?: string;
  stageExpression?: string;
  stageType?: 'standard' | 'approval' | string;
  approvalConfig?: WorkflowApprovalConfig;
  uiHint?: { icon?: string; terminal?: boolean; [key: string]: unknown };
  action?: WorkflowAction[];
}

export interface WorkflowDefinition {
  resourceType: 'WorkflowDefinition';
  id?: string;
  identifier?: Array<{ system?: string; value?: string }>;
  name?: string;
  title?: string;
  status?: string;
  meta?: { versionId?: string; lastUpdated?: string; profile?: string[] };
  targetResourceProfile?: string;
  stage: WorkflowStage[];
}

export interface WorkflowDefinitionBundle {
  resourceType: 'Bundle';
  entry?: Array<{ resource?: WorkflowDefinition }>;
}

export interface WorkflowAssignmentResult {
  resourceType: string;
  workflowDefinitionIdentifier: string;
  ruleId: string;
  authoringSource: string;
}

export interface AssetBusinessRule {
  ruleId: string;
  targetResourceType: string;
  triggerOperation: string;
  phase: string;
  mode: string;
  priority: number;
  pluginId: string;
  description?: string;
  enabled: boolean;
  properties: Record<string, unknown>;
  authoringSource: string;
}

export interface BusinessRuleWrite {
  ruleId: string;
  targetResourceType: string;
  triggerOperation: string;
  phase: string;
  mode: string;
  priority: number;
  enabled: boolean;
  pluginId: string;
  properties: Record<string, unknown>;
  description: string;
}

export interface EventTrigger {
  triggerId: string;
  topicRef: string;
  resourceType: string;
  condition?: string;
  scopeExtractor: string;
  suppressionWindow: string;
  consolidate: string;
  actionType: 'rest-hook' | 'persona-mission' | 'email' | 'fhir-write';
  actionConfig: Record<string, unknown>;
  enabled: boolean;
}

export interface FhirWritePreview {
  targetType?: string;
  operation?: string;
  body: Record<string, unknown>;
}

export interface SubscriptionTopicSummary {
  id: string;
  title?: string;
  description?: string;
  status: string;
  changeStatus?: string;
  resourceTrigger?: Array<{
    resource?: string;
    supportedInteraction?: string[];
  }>;
}

export interface OnboardingStage {
  stage: number;
  name: string;
  status: string;
  summary?: string | null;
  blockers?: string[];
}

export interface OnboardingSessionSummary {
  sessionId: string;
  status: string;
  title?: string | null;
  entityName?: string | null;
  currentPhase?: number | null;
  phaseStatus?: Record<string, string>;
  updatedAt?: string;
  specMarkdown?: string | null;
  entrySkill?: string | null;
  serviceChangeSetId?: string | null;
  lastToolSuccess?: string | null;
  lastToolError?: string | null;
  stages?: OnboardingStage[];
  conversation?: Array<{ role?: string; content?: string; message?: string }>;
}

type OnboardingSessionDto = OnboardingSessionSummary & {
  session_id?: string;
  title?: string | null;
  entity_name?: string | null;
  current_phase?: number | null;
  phase_status?: Record<string, string>;
  updated_at?: string;
  spec_markdown?: string | null;
  entry_skill?: string | null;
  last_tool_success?: string | null;
  last_tool_error?: string | null;
};

const get = async <Result>(
  path: string,
  notFoundMessage = 'This resource type is no longer configured.',
): Promise<Result> => {
  const base = (import.meta.env.VITE_AGENT_API_BASE_URL || '').replace(
    /\/+$/,
    '',
  );
  const headers = await getAuthenticatedHeaders({
    'X-Tenant-ID': import.meta.env.VITE_TENANT_ID || 'default',
  });
  const response = await fetch(`${base}/api/admin/data-assets${path}`, {
    headers,
    credentials: 'include',
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    if (response.status === 403)
      throw new Error('You do not have permission to view configured assets.');
    if (response.status === 404) throw new Error(notFoundMessage);
    throw new Error(`Unable to load configured assets (${response.status}).`);
  }
  return response.json() as Promise<Result>;
};

const request = async <Result>(path: string, init: RequestInit = {}) => {
  const base = (import.meta.env.VITE_AGENT_API_BASE_URL || '').replace(
    /\/+$/,
    '',
  );
  const headers = await getAuthenticatedHeaders({
    'X-Tenant-ID': import.meta.env.VITE_TENANT_ID || 'default',
    ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    ...(init.headers as Record<string, string> | undefined),
  });
  const response = await fetch(`${base}${path}`, {
    ...init,
    headers,
    credentials: 'include',
    signal: init.signal || AbortSignal.timeout(30000),
  });
  if (response.status === 204) return undefined as Result;
  const text = await response.text();
  let payload: any = {};
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = { message: text };
    }
  }
  if (!response.ok) {
    const outcome = payload.issue
      ?.map(
        (issue: { diagnostics?: string; details?: { text?: string } }) =>
          issue.diagnostics || issue.details?.text,
      )
      .filter(Boolean)
      .join('; ');
    throw new Error(
      outcome ||
        payload.message ||
        payload.error ||
        `Request failed (${response.status})`,
    );
  }
  return payload as Result;
};

export interface TriggerPersona {
  id: string;
  name: string;
  description?: string | null;
  version?: string | null;
  tenantOwned?: boolean;
}

export interface OperationGroupSummary {
  groupCode: string;
  displayName: string;
  description?: string | null;
  active: boolean;
  createdAt?: string;
}

export interface OperationGroupMember {
  groupCode: string;
  userId: string;
  effectiveStart?: string;
  effectiveEnd?: string | null;
  revokedAt?: string | null;
  grantedBy?: string | null;
}

export const listOperationGroupUserNames = async (): Promise<
  Record<string, string>
> => {
  const names: Record<string, string> = {};
  let page = 0;
  let last = false;
  while (!last) {
    const result = await request<{
      content: Array<{ id: string; username?: string | null }>;
      last: boolean;
    }>(
      `/api/admin/users?${new URLSearchParams({ page: String(page), size: '100' })}`,
    );
    if (!Array.isArray(result?.content) || typeof result.last !== 'boolean') {
      throw new Error('Invalid user directory response.');
    }
    for (const user of result.content) {
      if (user.username?.trim()) names[user.id] = user.username.trim();
    }
    last = result.last;
    page += 1;
  }
  return names;
};

export interface WorkflowApprovalInstance {
  resourceType: 'WorkflowInstance';
  id: string;
  subject?: { reference?: string; display?: string };
  subjectReference?: { reference?: string; display?: string };
  definition?: { reference?: string; display?: string };
  currentStage?: string;
  pendingApproval?: {
    stageId?: string;
    assignedTo?: string;
    group?: string;
    requestedAt?: string;
    requestedBy?: string;
    deadline?: string;
    comment?: string;
  };
  approvalHistory?: Array<Record<string, unknown>>;
}

interface FhirBundle {
  resourceType?: 'Bundle';
  entry?: Array<{ resource?: WorkflowApprovalInstance }>;
  link?: Array<{ relation?: string; url?: string }>;
}

const approvalSandboxHeaders = (sandboxId?: string): Record<string, string> =>
  sandboxId ? { 'X-Sandbox-ID': sandboxId, 'X-Sandbox-Via': 'PORTAL' } : {};

export const listMyPendingWorkflowApprovals = async (sandboxId?: string) => {
  const [capabilities, groups] = await Promise.all([
    getServiceCapabilities(),
    listMyOperationGroups(),
  ]);
  const queries: string[][] = [];
  if (capabilities.userId) queries.push(['assigned-to', capabilities.userId]);
  for (const group of groups) queries.push(['assigned-group', group.groupCode]);
  if (!queries.length) return [] as WorkflowApprovalInstance[];
  const bundles = await Promise.all(
    queries.map(([parameter, value]) => {
      const params = new URLSearchParams({
        [parameter]: value,
        'pending-approval': 'true',
        _count: '100',
      });
      return request<FhirBundle>(`/fhir/r5/WorkflowInstance?${params}`, {
        headers: approvalSandboxHeaders(sandboxId),
      });
    }),
  );
  const instances = bundles.flatMap((bundle) =>
    (bundle.entry || []).flatMap((entry) =>
      entry.resource ? [entry.resource] : [],
    ),
  );
  return [
    ...new Map(
      instances.filter((item) => item.id).map((item) => [item.id, item]),
    ).values(),
  ];
};

export const getWorkflowApprovalInstance = (
  instanceId: string,
  sandboxId?: string,
) =>
  request<WorkflowApprovalInstance>(
    `/fhir/r5/WorkflowInstance/${encodeURIComponent(instanceId)}`,
    { headers: approvalSandboxHeaders(sandboxId) },
  );

export const decideWorkflowApproval = (
  instanceId: string,
  decision: 'approve' | 'reject',
  comment?: string,
  sandboxId?: string,
) =>
  request<WorkflowApprovalInstance>(
    `/fhir/r5/WorkflowInstance/${encodeURIComponent(instanceId)}/$${decision}`,
    {
      method: 'POST',
      headers: approvalSandboxHeaders(sandboxId),
      body: JSON.stringify({
        resourceType: 'Parameters',
        parameter: comment?.trim()
          ? [{ name: 'comment', valueString: comment.trim() }]
          : [],
      }),
    },
  );

export const reassignWorkflowApproval = (
  instanceId: string,
  newAssignee: string,
  comment?: string,
  sandboxId?: string,
) =>
  request<WorkflowApprovalInstance>(
    `/fhir/r5/WorkflowInstance/${encodeURIComponent(instanceId)}/$reassign`,
    {
      method: 'POST',
      headers: approvalSandboxHeaders(sandboxId),
      body: JSON.stringify({
        resourceType: 'Parameters',
        parameter: [
          { name: 'newAssignee', valueString: newAssignee.trim() },
          ...(comment?.trim()
            ? [{ name: 'comment', valueString: comment.trim() }]
            : []),
        ],
      }),
    },
  );

export const listOperationGroups = (activeOnly = true) =>
  request<OperationGroupSummary[]>(
    `/api/admin/operation-groups?${new URLSearchParams({ activeOnly: String(activeOnly) })}`,
  );

export const createOperationGroup = (
  group: Pick<OperationGroupSummary, 'groupCode' | 'displayName'> & {
    description?: string;
  },
) =>
  request<OperationGroupSummary>('/api/admin/operation-groups', {
    method: 'POST',
    body: JSON.stringify(group),
  });

export const updateOperationGroup = (
  groupCode: string,
  updates: Pick<OperationGroupSummary, 'displayName'> & {
    description?: string;
  },
) =>
  request<OperationGroupSummary>(
    `/api/admin/operation-groups/${encodeURIComponent(groupCode)}`,
    {
      method: 'PUT',
      body: JSON.stringify({ groupCode, ...updates }),
    },
  );

export const deactivateOperationGroup = (groupCode: string) =>
  request<void>(
    `/api/admin/operation-groups/${encodeURIComponent(groupCode)}`,
    {
      method: 'DELETE',
    },
  );

export const listOperationGroupMembers = (groupCode: string) =>
  request<OperationGroupMember[]>(
    `/api/admin/operation-groups/${encodeURIComponent(groupCode)}/members`,
  );

export const addOperationGroupMember = (
  groupCode: string,
  userId: string,
  effectiveEnd?: string,
) =>
  request<OperationGroupMember>(
    `/api/admin/operation-groups/${encodeURIComponent(groupCode)}/members`,
    {
      method: 'POST',
      body: JSON.stringify({
        userId,
        ...(effectiveEnd ? { effectiveEnd } : {}),
      }),
    },
  );

export const removeOperationGroupMember = (groupCode: string, userId: string) =>
  request<void>(
    `/api/admin/operation-groups/${encodeURIComponent(groupCode)}/members/${encodeURIComponent(userId)}`,
    {
      method: 'DELETE',
    },
  );

export const listMyOperationGroups = () =>
  request<OperationGroupSummary[]>('/api/admin/me/operation-groups');

export const listTriggerPersonas = () =>
  request<TriggerPersona[]>('/api/admin/personas');

export const listConfiguredAssets = (changeSetId?: string) =>
  changeSetId
    ? request<ConfiguredAsset[]>('/api/admin/data-assets', {
        headers: { 'X-Sandbox-ID': changeSetId },
      })
    : get<ConfiguredAsset[]>('');
export const getDataSource = (resourceType: string, changeSetId?: string) =>
  request<DataSourceSetting>(
    `/api/admin/data-assets/${encodeURIComponent(resourceType)}/data-source`,
    {
      headers: changeSetId ? { 'X-Sandbox-ID': changeSetId } : {},
    },
  );
export const listDataSources = () =>
  request<DataSource[]>('/api/admin/data-sources');
export const getServiceCapabilities = () =>
  request<{
    userId?: string | null;
    tenantId?: string;
    roles?: string[];
    canWriteLive?: boolean;
    canWriteAllTenants: boolean;
    canReview?: boolean;
  }>('/api/admin/me/capabilities');
export const saveDataSource = (
  resourceType: string,
  changeSetId: string,
  setting: {
    appliesTo: 'TENANT' | 'ALL_TENANTS';
    kind: 'INTERNAL' | 'REGISTERED';
    providerId?: string;
    schema?: { name: string; type: string };
  },
) =>
  request<unknown>(
    `/api/admin/data-assets/${encodeURIComponent(resourceType)}/data-source`,
    {
      method: 'PUT',
      headers: { 'X-Sandbox-ID': changeSetId },
      body: JSON.stringify(setting),
    },
  );
export const testDataSource = (resourceType: string, changeSetId?: string) =>
  request<DataSourceTestResult>(
    `/api/admin/data-assets/${encodeURIComponent(resourceType)}/data-source/$test`,
    {
      method: 'POST',
      headers: changeSetId ? { 'X-Sandbox-ID': changeSetId } : {},
    },
  );
export const getConfiguredAsset = (resourceType: string) =>
  get<ConfiguredAssetDetail>(`/${encodeURIComponent(resourceType)}`);
export const getConfiguredAssetWorkflow = (resourceType: string) =>
  get<WorkflowDefinition>(
    `/${encodeURIComponent(resourceType)}/workflow`,
    'No workflow definition was found for this resource type.',
  );
export const assignConfiguredAssetWorkflow = (
  resourceType: string,
  workflowDefinitionIdentifier: string,
  changeSetId?: string,
) =>
  request<WorkflowAssignmentResult>(
    `/api/admin/data-assets/${encodeURIComponent(resourceType)}/workflow`,
    {
      method: 'PUT',
      headers: changeSetId ? { 'X-Sandbox-ID': changeSetId } : {},
      body: JSON.stringify({ workflowDefinitionIdentifier }),
    },
  );
export const removeConfiguredAssetWorkflow = (
  resourceType: string,
  changeSetId?: string,
) =>
  request<void>(
    `/api/admin/data-assets/${encodeURIComponent(resourceType)}/workflow`,
    {
      method: 'DELETE',
      headers: changeSetId ? { 'X-Sandbox-ID': changeSetId } : {},
    },
  );
export const listWorkflowDefinitions = () =>
  request<WorkflowDefinitionBundle>('/fhir/r5/WorkflowDefinition?_count=50');
export const listSandboxWorkflowDefinitions = (changeSetId: string) =>
  request<WorkflowDefinitionBundle>('/fhir/r5/WorkflowDefinition?_count=100', {
    headers: { 'X-Sandbox-ID': changeSetId },
  });
export const createSandboxWorkflow = (
  workflow: WorkflowDefinition,
  changeSetId: string,
) =>
  request<WorkflowDefinition>('/fhir/r5/WorkflowDefinition', {
    method: 'POST',
    headers: { 'X-Sandbox-ID': changeSetId },
    body: JSON.stringify(workflow),
  });
export const getSandboxWorkflow = (id: string, changeSetId: string) =>
  request<WorkflowDefinition>(
    `/fhir/r5/WorkflowDefinition/${encodeURIComponent(id)}`,
    {
      headers: { 'X-Sandbox-ID': changeSetId },
    },
  );
export const findWorkflowDefinition = (identifier: string) =>
  request<WorkflowDefinitionBundle>(
    `/fhir/r5/WorkflowDefinition?${new URLSearchParams({ identifier })}`,
  );
export const getAssetBusinessRules = (
  resourceType: string,
  changeSetId?: string,
) =>
  changeSetId
    ? request<AssetBusinessRule[]>(
        `/api/admin/data-assets/${encodeURIComponent(resourceType)}/rules`,
        { headers: { 'X-Sandbox-ID': changeSetId } },
      )
    : get<AssetBusinessRule[]>(`/${encodeURIComponent(resourceType)}/rules`);
export const disableConfiguredAsset = (resourceType: string) =>
  request<void>(`/api/admin/data-assets/${encodeURIComponent(resourceType)}`, {
    method: 'DELETE',
  });

export const createBusinessRule = (
  rule: BusinessRuleWrite,
  changeSetId?: string,
) =>
  request<AssetBusinessRule>(
    `/api/admin/data-assets/${encodeURIComponent(rule.targetResourceType)}/rules`,
    {
      method: 'POST',
      headers: changeSetId ? { 'X-Sandbox-ID': changeSetId } : {},
      body: JSON.stringify(rule),
    },
  );

export const replaceBusinessRule = (
  rule: BusinessRuleWrite,
  changeSetId?: string,
) =>
  request<AssetBusinessRule>(
    `/api/admin/data-assets/${encodeURIComponent(rule.targetResourceType)}/rules/${encodeURIComponent(rule.ruleId)}`,
    {
      method: 'PUT',
      headers: changeSetId ? { 'X-Sandbox-ID': changeSetId } : {},
      body: JSON.stringify(rule),
    },
  );

export const deleteBusinessRule = (
  resourceType: string,
  ruleId: string,
  changeSetId?: string,
) =>
  request<void>(
    `/api/admin/data-assets/${encodeURIComponent(resourceType)}/rules/${encodeURIComponent(ruleId)}`,
    {
      method: 'DELETE',
      headers: changeSetId ? { 'X-Sandbox-ID': changeSetId } : {},
    },
  );

export const listEventTriggers = (changeSetId?: string) =>
  request<EventTrigger[]>('/api/admin/event-triggers', {
    headers: changeSetId ? { 'X-Sandbox-ID': changeSetId } : {},
  });

export const listSubscriptionTopics = (changeSetId?: string) =>
  request<SubscriptionTopicSummary[]>('/api/admin/subscription-topics', {
    headers: changeSetId ? { 'X-Sandbox-ID': changeSetId } : {},
  });

export const validateSubscriptionTopic = (
  content: Record<string, unknown>,
  changeSetId: string,
) =>
  request<{
    valid: boolean;
    problems: Array<{ path?: string; message: string }>;
  }>('/api/admin/subscription-topics/$validate', {
    method: 'POST',
    headers: { 'X-Sandbox-ID': changeSetId },
    body: JSON.stringify({ content }),
  });

export const saveSubscriptionTopic = (
  id: string,
  content: Record<string, unknown>,
  changeSetId: string,
) =>
  request<SubscriptionTopicSummary>(
    `/api/admin/subscription-topics/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      headers: { 'X-Sandbox-ID': changeSetId },
      body: JSON.stringify({ content }),
    },
  );

export const createEventTrigger = (
  trigger: EventTrigger,
  changeSetId?: string,
) =>
  request<EventTrigger>('/api/admin/event-triggers', {
    method: 'POST',
    headers: changeSetId ? { 'X-Sandbox-ID': changeSetId } : {},
    body: JSON.stringify(trigger),
  });

export const replaceEventTrigger = (
  trigger: EventTrigger,
  changeSetId?: string,
) =>
  request<EventTrigger>(
    `/api/admin/event-triggers/${encodeURIComponent(trigger.triggerId)}`,
    {
      method: 'PUT',
      headers: changeSetId ? { 'X-Sandbox-ID': changeSetId } : {},
      body: JSON.stringify(trigger),
    },
  );

export const previewEventTrigger = (
  trigger: EventTrigger,
  resource: Record<string, unknown>,
) =>
  request<FhirWritePreview>('/api/admin/event-triggers/$preview', {
    method: 'POST',
    body: JSON.stringify({
      trigger: {
        ...trigger,
        actionConfig: {
          ...trigger.actionConfig,
          targetType:
            trigger.actionConfig.targetType ||
            trigger.actionConfig.resourceType,
        },
      },
      resource,
    }),
  });

export const deleteEventTrigger = (triggerId: string, changeSetId?: string) =>
  request<void>(`/api/admin/event-triggers/${encodeURIComponent(triggerId)}`, {
    method: 'DELETE',
    headers: changeSetId ? { 'X-Sandbox-ID': changeSetId } : {},
  });

export const listOnboardingSessions = () =>
  request<OnboardingSessionDto[]>('/api/sessions/service-onboarding').then(
    (sessions) => sessions.map(normalizeOnboardingSession),
  );

const inferOnboardingEntityName = (session: OnboardingSessionDto) => {
  const specMarkdown = session.specMarkdown ?? session.spec_markdown ?? '';
  const specHeading = specMarkdown.match(/^#\s+([A-Z][A-Za-z0-9]*)\b/m)?.[1];
  if (specHeading && !['DataAsset', 'Entity', 'Resource'].includes(specHeading))
    return specHeading;

  const conversation = session.conversation || [];
  const userText = conversation
    .filter((message) => message.role?.toLowerCase() === 'user')
    .map((message) => message.content || message.message || '')
    .join('\n');
  const requestedName = userText.match(
    /\b(?:resource|entity)\s+(?:named|called)\s+([A-Z][A-Za-z0-9]*)\b/,
  )?.[1];
  if (requestedName) return requestedName;

  const assistantText = conversation
    .filter((message) => message.role?.toLowerCase() === 'assistant')
    .map((message) => message.content || message.message || '')
    .reverse()
    .join('\n');
  const inferred =
    assistantText.match(
      /(?:sounds like|model(?:ing|led)?(?:\s+this\s+as)?)\s+(?:an?\s+)?\*{0,2}([A-Z][A-Za-z0-9]*)\*{0,2}(?=\s+(?:entity|resource)\b|[.,\s])/i,
    )?.[1] ||
    assistantText.match(/\*\*([A-Z][A-Za-z0-9]*)\*\*\s+entity\b/i)?.[1];
  return inferred && /^[A-Z]/.test(inferred) ? inferred : undefined;
};

const normalizeOnboardingSession = (
  session: OnboardingSessionDto,
): OnboardingSessionSummary => {
  const entityName =
    session.entityName ||
    session.entity_name ||
    inferOnboardingEntityName(session);
  return {
    ...session,
    sessionId: session.sessionId || session.session_id || '',
    title: session.title?.trim() || null,
    entityName,
    currentPhase: session.currentPhase ?? session.current_phase,
    phaseStatus: session.phaseStatus ?? session.phase_status,
    updatedAt: session.updatedAt ?? session.updated_at,
    specMarkdown: session.specMarkdown ?? session.spec_markdown,
    entrySkill: session.entrySkill ?? session.entry_skill,
    lastToolSuccess: session.lastToolSuccess ?? session.last_tool_success,
    lastToolError: session.lastToolError ?? session.last_tool_error,
  };
};

export const createOnboardingSession = (
  options: {
    entityName?: string;
    entrySkill?: string;
    title?: string;
  } = {},
) =>
  request<{
    sessionId: string;
    status: string;
    entrySkill?: string;
    serviceChangeSetId?: string | null;
  }>('/api/sessions/service-onboarding', {
    method: 'POST',
    body: JSON.stringify(options),
  });

const sessionStorageArtifacts = new Map<
  string,
  { entityName: string; artifacts: StorageArtifact[] }
>();

export const rememberStorageArtifacts = (
  sessionId: string,
  entityName: string,
  artifacts: StorageArtifact[],
) => {
  if (!artifacts.length) return;
  sessionStorageArtifacts.set(sessionId, { entityName, artifacts });
};

export const getStorageArtifactsForSession = (sessionId: string) =>
  sessionStorageArtifacts.get(sessionId)?.artifacts || null;

export const getStorageArtifacts = (entityName: string) =>
  [...sessionStorageArtifacts.entries()]
    .reverse()
    .find(([, saved]) => saved.entityName === entityName) || null;

export const getOnboardingSession = (sessionId: string) =>
  request<OnboardingSessionDto>(
    `/api/sessions/service-onboarding/${encodeURIComponent(sessionId)}`,
  ).then(normalizeOnboardingSession);

const readSseResponse = async (
  response: Response,
  onEvent: (event: { type: string; data: string }) => void,
  signal?: AbortSignal,
) => {
  if (!response.ok || !response.body) {
    const body = await response.text().catch(() => '');
    throw new Error(body || `Onboarding stream failed (${response.status}).`);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let eventName = 'message';
  let dataLines: string[] = [];
  const dispatch = () => {
    onEvent({ type: eventName, data: dataLines.join('\n') });
    eventName = 'message';
    dataLines = [];
  };
  while (!signal?.aborted) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (!line) dispatch();
      else if (line.startsWith('event:')) eventName = line.slice(6).trim();
      else if (line.startsWith('data:'))
        dataLines.push(line.slice(5).replace(/^ /, ''));
    }
  }
  if (buffer.startsWith('data:'))
    dataLines.push(buffer.slice(5).replace(/^ /, ''));
  if (dataLines.length) dispatch();
};

export const sendOnboardingMessage = async (
  sessionId: string,
  message: string,
  onEvent: (event: { type: string; data: string }) => void,
  signal?: AbortSignal,
) => {
  const base = (import.meta.env.VITE_AGENT_API_BASE_URL || '').replace(
    /\/+$/,
    '',
  );
  const headers = await getAuthenticatedHeaders({
    'X-Tenant-ID': import.meta.env.VITE_TENANT_ID || 'default',
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
  });
  const response = await fetch(
    `${base}/api/sessions/service-onboarding/${encodeURIComponent(sessionId)}/messages`,
    {
      method: 'POST',
      headers,
      credentials: 'include',
      signal: signal || AbortSignal.timeout(120000),
      body: JSON.stringify({ message }),
    },
  );
  await readSseResponse(response, onEvent, signal);
};

export const pauseOnboardingSession = (sessionId: string) =>
  request<void>(
    `/api/sessions/service-onboarding/${encodeURIComponent(sessionId)}/pause`,
    { method: 'POST' },
  );

export const abandonOnboardingSession = (sessionId: string) =>
  request<void>(
    `/api/sessions/service-onboarding/${encodeURIComponent(sessionId)}`,
    { method: 'DELETE' },
  );

export const streamOnboardingSession = async (
  sessionId: string,
  onEvent: (event: { type: string; data: string }) => void,
  signal: AbortSignal,
) => {
  const base = (import.meta.env.VITE_AGENT_API_BASE_URL || '').replace(
    /\/+$/,
    '',
  );
  const headers = await getAuthenticatedHeaders({
    'X-Tenant-ID': import.meta.env.VITE_TENANT_ID || 'default',
    Accept: 'text/event-stream',
  });
  const response = await fetch(
    `${base}/api/sessions/service-onboarding/${encodeURIComponent(sessionId)}/stream`,
    { headers, credentials: 'include', signal },
  );
  await readSseResponse(response, onEvent, signal);
};
