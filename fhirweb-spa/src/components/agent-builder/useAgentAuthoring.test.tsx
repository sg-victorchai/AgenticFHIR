import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import {
  agentBuilderService,
  type AuthoringSession,
} from '../../services/agentBuilderService';
import { useAgentAuthoring } from './useAgentAuthoring';

vi.mock('../../services/agentBuilderService', () => ({
  agentBuilderService: {
    getModels: vi.fn(async () => ({ models: [], defaultModelId: 'default' })),
    getSession: vi.fn(),
    resumeSession: vi.fn(),
    streamMessage: vi.fn(),
    reviewSession: vi.fn(),
  },
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('reopens review before streaming and retains an SSE phase over stale metadata', async () => {
  const session: AuthoringSession = {
    session_id: 'review-1',
    authoring_mode: 'FROM_SCRATCH',
    persona_type: 'AGENT',
    status: 'AWAITING_REVIEW',
    current_phase: 0,
    created_at: '',
    updated_at: '',
  };
  vi.mocked(agentBuilderService.getSession).mockResolvedValue(session);
  vi.mocked(agentBuilderService.resumeSession).mockResolvedValue({
    session_id: 'review-1',
    status: 'AWAITING_REVIEW',
    current_phase: 0,
    conversation_turn_count: 0,
    conversation: [],
  });
  vi.mocked(agentBuilderService.streamMessage).mockImplementation(
    async (_id, _message, onToken, onStep) => {
      expect(agentBuilderService.reviewSession).toHaveBeenCalledWith(
        'review-1',
        'reject',
        'Wire message',
      );
      onToken('First ');
      onToken('second');
      onStep?.('P0_COHORT_CHECK');
    },
  );
  const refresh = vi.fn(async () => undefined);
  const { result } = renderHook(() =>
    useAgentAuthoring({
      busy: false,
      onBusyChange: vi.fn(),
      onNotify: vi.fn(),
      onOpen: vi.fn(),
      onRefreshWorkspace: refresh,
    }),
  );
  await waitFor(() =>
    expect(result.current.state.chosenModelId).toBe('default'),
  );
  await act(async () => {
    await result.current.resumeSession(session);
  });
  await act(async () => {
    await result.current.streamAuthoringTurn(
      'review-1',
      'Wire message',
      'Display message',
    );
  });
  expect(result.current.state.sessionTurns).toEqual([
    { role: 'user', content: 'Display message' },
    { role: 'assistant', content: 'First second' },
  ]);
  expect(result.current.state.authoringStep).toBe('P0_COHORT_CHECK');
  expect(result.current.state.chatBusy).toBe(false);
  expect(refresh).toHaveBeenCalledTimes(1);
});
