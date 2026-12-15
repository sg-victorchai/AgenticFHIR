// Agent mission service for submitting/tracking AgentPersona missions
// (patient-agnostic — no X-Patient-ID; mirrors the digital-twin mission contract
// used by AgentConversationModal, minus per-patient scoping)
import { ready } from 'fhirclient/browser';
import { getAuthenticatedHeaders } from './auth/oidc';
import { extractOperationOutcomeText } from '../utils/fhirError';
import {
  AgentInterventionRequest,
  AgentSource,
  CostBreakdown,
  MissionExecutionResult,
  PersonaParametersResponse,
} from '../types/agent';

// Agent/AI API base URL (separate from FHIR server URL)
let AGENT_API_BASE_URL =
  import.meta.env.VITE_AGENT_API_BASE_URL || 'http://localhost:8080';

// Helper function - CORS now enabled on Azure server, so no proxy needed
const getApiProxyUrl = (url: string): string => {
  // Return URL as-is since CORS is now enabled on the Azure server
  return url.replace(/\/+$/, '');
};

// Use proxy URL in development mode
AGENT_API_BASE_URL = getApiProxyUrl(AGENT_API_BASE_URL);
console.log(
  'Agent API Base URL:',
  import.meta.env.VITE_AGENT_API_BASE_URL,
  '→',
  AGENT_API_BASE_URL,
);

const API_KEY = import.meta.env.VITE_API_KEY;
if (!API_KEY && import.meta.env.DEV) {
  console.warn(
    'VITE_API_KEY environment variable is not set. Some operations may fail.',
  );
}

const resolveTenantId = (): string | null => {
  const direct =
    sessionStorage.getItem('tenantId') ||
    sessionStorage.getItem('tenant_id') ||
    localStorage.getItem('tenantId') ||
    localStorage.getItem('tenant_id');

  if (direct) return direct;

  for (const key of Object.keys(sessionStorage)) {
    const raw = sessionStorage.getItem(key);
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw) as {
        tenantId?: string;
        tenant_id?: string;
        tenant?: string;
        tokenResponse?: {
          tenantId?: string;
          tenant_id?: string;
          tenant?: string;
        };
      };
      const tenant =
        parsed.tenantId ||
        parsed.tenant_id ||
        parsed.tenant ||
        parsed.tokenResponse?.tenantId ||
        parsed.tokenResponse?.tenant_id ||
        parsed.tokenResponse?.tenant;
      if (tenant) return tenant;
    } catch {
      // Ignore non-JSON values in session storage.
    }
  }

  return null;
};

const buildAuthHeaders = async (): Promise<Record<string, string>> => {
  let accessToken: string | undefined;
  let tenantId: string | null = resolveTenantId();

  try {
    const smartClient = await ready();
    accessToken = smartClient.state.tokenResponse?.access_token;
    const smartTenant = (smartClient.state as any)?.tenantId;
    if (!tenantId && smartTenant) tenantId = smartTenant;
  } catch {
    // No active SMART session — fall back to session-derived context.
  }

  const resolvedTenantId =
    tenantId || import.meta.env.VITE_TENANT_ID || 'default';

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Tenant-ID': resolvedTenantId,
  };

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  } else if (API_KEY) {
    headers['x-api-key'] = API_KEY;
  }

  return getAuthenticatedHeaders(headers);
};

const parseJsonSafely = (text: string): any => {
  if (!text || !text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
};

// Builds a user-facing message from a failed response, preferring the
// backend's OperationOutcome diagnostics when present.
const buildResponseErrorMessage = (parsed: any, fallback: string): string =>
  extractOperationOutcomeText(parsed) || parsed?.message || fallback;

const normalizeMissionPayload = (payload: any): MissionExecutionResult => {
  const asObject = payload && typeof payload === 'object' ? payload : {};

  // The real backend nests the execution outcome inside a JSON-encoded
  // `result` string ({"outputs":{...},"success":bool,"summary":string,
  // "failureReason":string}) rather than putting outputs/failureReason
  // directly on the mission object.
  let result: Record<string, any> = {};
  if (typeof asObject.result === 'string' && asObject.result.trim()) {
    try {
      result = JSON.parse(asObject.result);
    } catch {
      // Leave result empty if it isn't valid JSON.
    }
  } else if (asObject.result && typeof asObject.result === 'object') {
    result = asObject.result;
  }

  // If result is empty, reconstruct it from asObject (handles flattened API responses)
  if (Object.keys(result).length === 0) {
    result = {
      outputs: asObject.outputs,
      success: asObject.success,
      summary: asObject.summary,
      failureReason: asObject.failureReason,
      hitlTriggerReason: asObject.hitlTriggerReason,
      proposedPlan: asObject.proposedPlan,
    };
  }

  const outputs = {
    ...(result.outputs && typeof result.outputs === 'object'
      ? result.outputs
      : {}),
    ...(asObject.outputs && typeof asObject.outputs === 'object'
      ? asObject.outputs
      : {}),
  } as Record<string, any>;

  // Extract carePlansCreated from multiple possible locations
  let carePlansCreated = outputs.carePlansCreated;

  // If not found in outputs, try parsing from summary (which may contain nested JSON)
  if (
    !carePlansCreated &&
    result.summary &&
    typeof result.summary === 'string'
  ) {
    try {
      // The summary might be a markdown code block with JSON, e.g., ```json\n{...}\n```
      const summaryText = result.summary
        .replace(/^```.*?\n/, '')
        .replace(/\n```$/, '');
      const summaryJson = JSON.parse(summaryText);
      carePlansCreated = summaryJson?.parameters?.outputs?.carePlansCreated;
    } catch {
      // Summary is not JSON, leave it alone
    }
  }

  // Fallback: check top level asObject
  if (!carePlansCreated) {
    carePlansCreated = asObject.carePlansCreated;
  }

  // Extract createdResourceIds - list of resource IDs created by the mission
  let createdResourceIds = outputs.createdResourceIds;
  if (!createdResourceIds) {
    createdResourceIds = asObject.createdResourceIds;
  }

  const normalized = {
    missionId: asObject.missionId || asObject.id || asObject.executionId || '',
    status: (asObject.status || 'PENDING') as MissionExecutionResult['status'],
    goal: asObject.goal || '',
    outputs: {
      // Pass the complete result object (including proposedPlan, hitlTriggerReason, etc.) as JSON string
      // This allows MissionOutcomeDisplay to parse structured outcomes
      response: outputs.response || JSON.stringify(result) || asObject.summary,
      confidence: outputs.confidence,
      sources: outputs.sources as AgentSource[] | undefined,
      disclaimer: outputs.disclaimer,
      executionTimeMs: outputs.executionTimeMs,
      tokensUsed: outputs.tokensUsed,
      costBreakdown: outputs.costBreakdown as CostBreakdown | undefined,
      carePlansCreated: carePlansCreated,
      createdResourceIds: createdResourceIds,
      cohortMetrics:
        outputs.cohortMetrics && typeof outputs.cohortMetrics === 'object'
          ? outputs.cohortMetrics
          : undefined,
    },
    failureReason:
      asObject.failureReason ||
      asObject.error ||
      result.failureReason ||
      undefined,
    startedAt: asObject.startedAt || asObject.createdAt,
    completedAt: asObject.completedAt,
    auditTrail: asObject.auditTrail,
  };

  return normalized;
};

// Extracts a resource list from whatever envelope shape the endpoint returns
// (plain array, FHIR-ish Bundle, or an { entry|items|missions|data } wrapper).
const extractList = (parsed: any): any[] => {
  if (Array.isArray(parsed)) return parsed;
  if (Array.isArray(parsed?.entry)) {
    return parsed.entry.map((e: any) => e.resource ?? e);
  }
  return parsed?.missions || parsed?.items || parsed?.data || [];
};

export const agentMissionService = {
  async getPersonaParameters(
    personaId: string,
  ): Promise<PersonaParametersResponse> {
    const headers = await buildAuthHeaders();
    delete headers['Content-Type'];

    const response = await fetch(
      `${AGENT_API_BASE_URL}/api/agent/AgentPersona/${encodeURIComponent(personaId)}/$parameters`,
      { headers },
    );

    if (!response.ok) {
      const parsed = parseJsonSafely(await response.text());
      throw new Error(
        buildResponseErrorMessage(
          parsed,
          `Failed to fetch persona parameters (${response.status})`,
        ),
      );
    }

    return parseJsonSafely(await response.text());
  },

  async submitMission(
    personaId: string,
    goal: string,
    delegatedBy: string,
    context?: Record<string, any>,
  ): Promise<MissionExecutionResult> {
    const headers = await buildAuthHeaders();

    const missionContext = {
      delegatedBy,
      channel: 'care-coordinator-portal',
      ...(context || {}),
    };

    const response = await fetch(
      `${AGENT_API_BASE_URL}/api/agent/AgentPersona/${personaId}/AgentMission`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          goal,
          context: missionContext,
        }),
      },
    );

    const parsed = parseJsonSafely(await response.text());

    if (!response.ok) {
      throw new Error(
        buildResponseErrorMessage(
          parsed,
          `Failed to submit mission (${response.status})`,
        ),
      );
    }

    return normalizeMissionPayload(parsed);
  },

  async getMissionStatus(missionId: string): Promise<MissionExecutionResult> {
    const headers = await buildAuthHeaders();
    delete headers['Content-Type'];

    const response = await fetch(
      `${AGENT_API_BASE_URL}/api/agent/AgentMission/${encodeURIComponent(missionId)}`,
      { headers },
    );

    if (!response.ok) {
      const parsed = parseJsonSafely(await response.text());
      throw new Error(
        buildResponseErrorMessage(
          parsed,
          `Status check failed (${response.status})`,
        ),
      );
    }

    const parsed = parseJsonSafely(await response.text());
    return normalizeMissionPayload(parsed);
  },

  async getMissionsByPersona(
    personaId: string,
  ): Promise<MissionExecutionResult[]> {
    const headers = await buildAuthHeaders();
    delete headers['Content-Type'];

    const response = await fetch(
      `${AGENT_API_BASE_URL}/api/agent/AgentMission?personaId=${encodeURIComponent(personaId)}`,
      { headers },
    );

    if (!response.ok) {
      const parsed = parseJsonSafely(await response.text());
      throw new Error(
        buildResponseErrorMessage(
          parsed,
          `Failed to load missions (${response.status})`,
        ),
      );
    }

    const parsed = parseJsonSafely(await response.text());
    return extractList(parsed).map(normalizeMissionPayload);
  },

  async cancelMission(missionId: string): Promise<void> {
    const headers = await buildAuthHeaders();
    delete headers['Content-Type'];

    const response = await fetch(
      `${AGENT_API_BASE_URL}/api/agent/AgentMission/${encodeURIComponent(missionId)}/$cancel`,
      { method: 'DELETE', headers },
    );

    if (!response.ok) {
      const parsed = parseJsonSafely(await response.text());
      throw new Error(
        buildResponseErrorMessage(
          parsed,
          `Failed to cancel mission (${response.status})`,
        ),
      );
    }
  },

  async getPendingInterventions(): Promise<AgentInterventionRequest[]> {
    const headers = await buildAuthHeaders();
    delete headers['Content-Type'];

    const response = await fetch(
      `${AGENT_API_BASE_URL}/api/agent/AgentInterventionRequest?status=PENDING`,
      { headers },
    );

    if (!response.ok) {
      const parsed = parseJsonSafely(await response.text());
      throw new Error(
        buildResponseErrorMessage(
          parsed,
          `Failed to load interventions (${response.status})`,
        ),
      );
    }

    const parsed = parseJsonSafely(await response.text());
    return extractList(parsed).filter((r) => r?.id);
  },

  async resolveIntervention(
    interventionId: string,
    decision: string,
    notes?: string,
  ): Promise<void> {
    const headers = await buildAuthHeaders();

    const body: Record<string, any> = { decision };
    if (notes) {
      body.notes = notes;
    }

    const response = await fetch(
      `${AGENT_API_BASE_URL}/api/agent/AgentInterventionRequest/${encodeURIComponent(interventionId)}`,
      {
        method: 'PATCH',
        headers,
        body: JSON.stringify(body),
      },
    );

    if (!response.ok) {
      const parsed = parseJsonSafely(await response.text());
      throw new Error(
        buildResponseErrorMessage(
          parsed,
          `Failed to resolve intervention (${response.status})`,
        ),
      );
    }
  },
};
