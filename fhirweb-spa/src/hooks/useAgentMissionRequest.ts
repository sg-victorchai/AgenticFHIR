import type {
  AgentEndpointConfig,
  MissionExecutionResult,
} from '../types/agent';
import { getAuthenticatedHeaders } from '../services/auth/oidc';
import { extractOperationOutcomeText } from '../utils/fhirError';
import { fetchWithTimeout } from '../utils/fetchWithTimeout';
import { normalizeMissionPayload } from '../utils/normalizeMissionPayload';

interface AgentMissionRequestOptions {
  agentConfig: AgentEndpointConfig;
  patientId: string;
  tenantId: string;
  accessToken?: string;
  isClinician: boolean;
  conversationId: string;
}

const parseJsonSafely = (text: string): any => {
  if (!text || !text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
};

export const useAgentMissionRequest = ({
  agentConfig,
  patientId,
  tenantId,
  accessToken,
  isClinician,
  conversationId,
}: AgentMissionRequestOptions) => {
  const agentApiUrl = (path: string): string => {
    const endpoint = agentConfig.endpoint;
    if (/^https?:\/\//i.test(endpoint)) {
      try {
        return `${new URL(endpoint).origin}${path}`;
      } catch {
        return path;
      }
    }
    if (endpoint.startsWith('/')) {
      const match = endpoint.match(/^(\/[^/]+)/);
      return `${match ? match[1] : ''}${path}`;
    }
    return path;
  };

  const buildAgentHeaders = async (
    extra: Record<string, string> = {},
    includeContentType = false,
  ): Promise<Record<string, string>> => {
    const headers: Record<string, string> = {
      ...(includeContentType ? { 'Content-Type': 'application/json' } : {}),
      'X-Tenant-ID': tenantId,
      ...(agentConfig.headers || {}),
      ...extra,
    };
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
    return getAuthenticatedHeaders(headers);
  };

  const submitMissionRequest = async (
    goal: string,
  ): Promise<MissionExecutionResult> => {
    const selectedPatientId = patientId?.trim();
    if (isClinician && !selectedPatientId) {
      throw new Error('Select a patient before submitting.');
    }

    const authenticatedHeaders = await buildAgentHeaders({}, true);
    const response = await fetchWithTimeout(agentConfig.endpoint, {
      method: 'POST',
      headers: authenticatedHeaders,
      body: JSON.stringify({
        goal,
        context: {
          channel: isClinician ? 'ehr-widget' : 'patient-portal',
          ...(isClinician ? { conversationId } : {}),
          ...(agentConfig.missionContext || {}),
          patientId: selectedPatientId,
        },
      }),
      timeout: 75000,
    });

    const parsed = parseJsonSafely(await response.text());
    if (!response.ok) {
      throw new Error(
        extractOperationOutcomeText(parsed) ||
          parsed.message ||
          `Failed to create mission (${response.status})`,
      );
    }

    return normalizeMissionPayload(parsed, response.headers);
  };

  const fetchMissionStatus = async (
    missionId: string,
  ): Promise<MissionExecutionResult> => {
    const authenticatedHeaders = await buildAgentHeaders();
    const statusUrl = agentApiUrl(
      `/api/agent/AgentMission/${encodeURIComponent(missionId)}`,
    );
    const response = await fetchWithTimeout(statusUrl, {
      headers: authenticatedHeaders,
      timeout: 10000,
    });

    const parsed = parseJsonSafely(await response.text());
    if (!response.ok) {
      throw new Error(
        extractOperationOutcomeText(parsed) ||
          `Status check failed (${response.status})`,
      );
    }

    return normalizeMissionPayload(parsed, response.headers);
  };

  return {
    agentApiUrl,
    buildAgentHeaders,
    submitMissionRequest,
    fetchMissionStatus,
  };
};
