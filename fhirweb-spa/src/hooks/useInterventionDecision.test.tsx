import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchWithTimeout } from '../utils/fetchWithTimeout';
import { useInterventionDecision } from './useInterventionDecision';

vi.mock('../utils/fetchWithTimeout', () => ({
  fetchWithTimeout: vi.fn(),
}));

const fetchWithTimeoutMock = vi.mocked(fetchWithTimeout);
const intervention = { id: 'intervention-1', missionId: 'mission-1' };

const createOptions = () => ({
  intervention,
  notes: '',
  buildUrl: (id: string) => `/api/AgentInterventionRequest/${id}`,
  buildHeaders: vi.fn().mockResolvedValue({ Authorization: 'Bearer test' }),
  onSuccess: vi.fn(),
});

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe('useInterventionDecision', () => {
  it('requires notes for change requests without sending a patch', async () => {
    const options = createOptions();
    const { result } = renderHook(() => useInterventionDecision(options));

    await act(async () => result.current.submitDecision('request-changes'));

    expect(result.current.error).toBe(
      'Please add notes describing what the AI should change.',
    );
    expect(result.current.isSubmitting).toBe(false);
    expect(fetchWithTimeoutMock).not.toHaveBeenCalled();
  });

  it('patches a decision and calls continuation with trimmed notes on success', async () => {
    const options = { ...createOptions(), notes: '  update the plan  ' };
    fetchWithTimeoutMock.mockResolvedValue(new Response('{}'));
    const { result } = renderHook(() => useInterventionDecision(options));

    await act(async () => result.current.submitDecision('approve'));

    expect(fetchWithTimeoutMock).toHaveBeenCalledExactlyOnceWith(
      '/api/AgentInterventionRequest/intervention-1',
      {
        method: 'PATCH',
        headers: { Authorization: 'Bearer test' },
        body: JSON.stringify({ decision: 'approve', notes: 'update the plan' }),
        timeout: 15000,
      },
    );
    expect(options.onSuccess).toHaveBeenCalledExactlyOnceWith({
      decision: 'approve',
      notes: 'update the plan',
      missionId: 'mission-1',
    });
    expect(result.current.error).toBeNull();
    expect(result.current.isSubmitting).toBe(false);
  });

  it('exposes parsed server errors without continuing the mission', async () => {
    const options = createOptions();
    fetchWithTimeoutMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          resourceType: 'OperationOutcome',
          issue: [{ diagnostics: 'Decision is no longer pending.' }],
        }),
        { status: 409 },
      ),
    );
    const { result } = renderHook(() => useInterventionDecision(options));

    await act(async () => result.current.submitDecision('reject'));

    expect(result.current.error).toBe('Decision is no longer pending.');
    expect(options.onSuccess).not.toHaveBeenCalled();
    expect(result.current.isSubmitting).toBe(false);
  });
});
