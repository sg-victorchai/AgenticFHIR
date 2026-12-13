import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuthenticatedHeaders } from '../services/auth/oidc';
import { fetchWithTimeout } from '../utils/fetchWithTimeout';
import type { AgentEndpointConfig } from '../types/agent';
import { useAgentMissionRequest } from './useAgentMissionRequest';

vi.mock('../services/auth/oidc', () => ({
  getAuthenticatedHeaders: vi.fn(async (headers) => headers),
}));
vi.mock('../utils/fetchWithTimeout', () => ({ fetchWithTimeout: vi.fn() }));

const fetchMock = vi.mocked(fetchWithTimeout);
const authHeadersMock = vi.mocked(getAuthenticatedHeaders);

const config: AgentEndpointConfig = {
  endpoint: '/api-azure/api/agent/AgentPersona/test/AgentMission',
  personaId: 'test',
};

const createRequest = (
  overrides: Partial<Parameters<typeof useAgentMissionRequest>[0]> = {},
) =>
  renderHook(() =>
    useAgentMissionRequest({
      agentConfig: config,
      patientId: ' patient-1 ',
      tenantId: 'tenant-1',
      accessToken: 'token-1',
      isClinician: true,
      conversationId: 'conversation-1',
      ...overrides,
    }),
  );

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('useAgentMissionRequest', () => {
  it('rejects clinician submissions without a selected patient before requesting auth', async () => {
    const { result } = createRequest({ patientId: '  ' });

    await expect(
      act(() => result.current.submitMissionRequest('Review results')),
    ).rejects.toThrow('Select a patient before submitting.');

    expect(authHeadersMock).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends the mission payload, tenant/custom/auth headers, and initial timeout', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ missionId: 'mission-1', status: 'RUNNING' }),
      ),
    );
    const { result } = createRequest({
      agentConfig: {
        ...config,
        headers: { 'X-Extra': 'extra', Authorization: 'configured-token' },
        missionContext: {
          patientId: 'context-patient',
          delegatedBy: 'clinician-1',
        },
      },
    });

    let mission;
    await act(async () => {
      mission = await result.current.submitMissionRequest('Review results');
    });

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(config.endpoint, {
      method: 'POST',
      headers: expect.objectContaining({
        'Content-Type': 'application/json',
        'X-Tenant-ID': 'tenant-1',
        'X-Extra': 'extra',
        Authorization: 'Bearer token-1',
      }),
      body: JSON.stringify({
        goal: 'Review results',
        context: {
          channel: 'ehr-widget',
          conversationId: 'conversation-1',
          patientId: 'patient-1',
          delegatedBy: 'clinician-1',
        },
      }),
      timeout: 75000,
    });
    expect(authHeadersMock).toHaveBeenCalledWith(
      expect.objectContaining({ 'X-Tenant-ID': 'tenant-1' }),
    );
    expect(mission).toMatchObject({
      missionId: 'mission-1',
      status: 'RUNNING',
    });
  });

  it.each([
    [
      '/api-azure/api/agent/AgentPersona/test/AgentMission',
      '/api-azure/api/agent/AgentMission/mission%2F1',
    ],
    [
      'https://agent.example/proxy/api/agent/AgentMission',
      'https://agent.example/api/agent/AgentMission/mission%2F1',
    ],
  ])(
    'uses the expected status URL for endpoint %s',
    async (endpoint, expectedUrl) => {
      fetchMock.mockResolvedValueOnce(
        new Response(
          JSON.stringify({ missionId: 'mission-1', status: 'RUNNING' }),
        ),
      );
      const { result } = createRequest({
        agentConfig: { ...config, endpoint },
      });

      await act(async () => {
        await result.current.fetchMissionStatus('mission/1');
      });

      expect(fetchMock).toHaveBeenCalledExactlyOnceWith(expectedUrl, {
        headers: expect.objectContaining({
          'X-Tenant-ID': 'tenant-1',
          Authorization: 'Bearer token-1',
        }),
        timeout: 10000,
      });
    },
  );

  it('parses OperationOutcome diagnostics from failed status responses', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          resourceType: 'OperationOutcome',
          issue: [{ severity: 'error', diagnostics: 'Mission is unavailable' }],
        }),
        { status: 503 },
      ),
    );
    const { result } = createRequest();

    await expect(
      act(() => result.current.fetchMissionStatus('mission-1')),
    ).rejects.toThrow('Mission is unavailable');
  });
});
