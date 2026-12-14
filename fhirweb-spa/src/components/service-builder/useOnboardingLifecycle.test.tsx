import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  abandonOnboardingSession,
  createOnboardingSession,
  getOnboardingSession,
  listOnboardingSessions,
  pauseOnboardingSession,
} from '../../services/configuredAssetsService';
import {
  getServiceChangeSet,
  listServiceChangeSets,
} from '../../services/serviceChangeSetService';
import { useOnboardingLifecycle } from './useOnboardingLifecycle';

vi.mock('../../services/configuredAssetsService', () => ({
  abandonOnboardingSession: vi.fn(),
  createOnboardingSession: vi.fn(),
  getOnboardingSession: vi.fn(),
  listOnboardingSessions: vi.fn(),
  pauseOnboardingSession: vi.fn(),
}));
vi.mock('../../services/serviceChangeSetService', () => ({
  getServiceChangeSet: vi.fn(),
  listServiceChangeSets: vi.fn(),
}));

const events = () => ({
  onStarted: vi.fn(),
  onResumed: vi.fn(),
  onSessionUpdated: vi.fn(),
  onInterruptedRefresh: vi.fn(),
  onRuleAuthoringFinished: vi.fn(),
});

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  vi.mocked(listOnboardingSessions).mockResolvedValue([]);
  vi.mocked(listServiceChangeSets).mockResolvedValue([]);
  vi.mocked(getServiceChangeSet).mockResolvedValue({
    data: {
      items: [
        { type: 'RESOURCE_CONFIG', action: 'CREATE', key: 'Claim' },
        { type: 'RESOURCE_CONFIG', action: 'DELETE', key: 'OldClaim' },
        { type: 'BUSINESS_RULE', action: 'CREATE', key: 'claim-rule' },
      ],
    },
  } as never);
  vi.mocked(createOnboardingSession).mockResolvedValue({
    sessionId: 'session-1',
    status: 'ACTIVE',
    entrySkill: 'fhir4java-map-entity-storage',
    serviceChangeSetId: 'set-1',
  });
  vi.mocked(getOnboardingSession).mockResolvedValue({
    sessionId: 'session-1',
    status: 'COMPLETED',
    currentPhase: 4,
    conversation: [{ role: 'assistant', content: 'Saved response' }],
  });
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('onboarding lifecycle', () => {
  it('hydrates session history with the unique non-discarded change set', async () => {
    vi.mocked(listOnboardingSessions).mockResolvedValue([
      {
        sessionId: 'session-1',
        status: 'ACTIVE',
        title: 'Onboarding session 00000000-0000-0000-0000-000000000001',
        entityName: 'Claim',
      },
    ]);
    vi.mocked(listServiceChangeSets).mockResolvedValue([
      {
        sessionId: 'session-1',
        serviceChangeSetId: 'set-discarded',
        status: 'DISCARDED',
      },
      {
        sessionId: 'session-1',
        serviceChangeSetId: 'set-1',
        status: 'DRAFT',
        title: 'Claim draft',
      },
    ] as never);
    const callbacks = events();
    const { result } = renderHook(() =>
      useOnboardingLifecycle(undefined, false, undefined, callbacks),
    );
    await waitFor(() => expect(result.current.busy).toBe(false));
    expect(result.current.sessions).toEqual([
      expect.objectContaining({
        sessionId: 'session-1',
        serviceChangeSetId: 'set-1',
        setTitle: 'Claim draft',
        resourceTypes: ['Claim'],
      }),
    ]);
    expect(getServiceChangeSet).toHaveBeenCalledWith('set-1');
  });

  it('starts with the launch stage and persists the established session keys', async () => {
    const callbacks = events();
    const { result } = renderHook(() =>
      useOnboardingLifecycle(
        {
          entityName: 'Claim',
          setupTitle: 'Claims setup',
          entrySkill: 'fhir4java-map-entity-storage',
        },
        false,
        undefined,
        callbacks,
      ),
    );
    await act(async () => {
      await result.current.start();
    });
    expect(result.current.session?.serviceChangeSetId).toBe('set-1');
    expect(result.current.showSessionHistory).toBe(false);
    expect(callbacks.onStarted).toHaveBeenCalledWith(
      expect.objectContaining({ phase: 3 }),
    );
    expect(sessionStorage.getItem('service-onboarding-session')).toBe(
      'session-1',
    );
    expect(sessionStorage.getItem('service-onboarding-title:session-1')).toBe(
      'Claims setup',
    );
    expect(sessionStorage.getItem('service-onboarding-context:session-1')).toBe(
      'storage',
    );
  });

  it('resumes a completed session, restores its conversation and persists the active id', async () => {
    sessionStorage.setItem('service-onboarding-context:session-1', 'reconcile');
    const callbacks = events();
    const { result } = renderHook(() =>
      useOnboardingLifecycle(undefined, false, 'session-1', callbacks),
    );
    await waitFor(() =>
      expect(result.current.session?.sessionId).toBe('session-1'),
    );
    expect(result.current.complete).toBe(true);
    expect(callbacks.onResumed).toHaveBeenCalledWith(
      expect.objectContaining({
        messages: [{ role: 'assistant', content: 'Saved response' }],
      }),
    );
    expect(sessionStorage.getItem('service-onboarding-session')).toBe(
      'session-1',
    );
    expect(sessionStorage.getItem('service-onboarding-context:session-1')).toBe(
      'reconcile',
    );
  });

  it('refreshes interrupted history and updates session completion and phase', async () => {
    vi.mocked(getOnboardingSession).mockResolvedValue({
      sessionId: 'session-1',
      status: 'COMPLETED',
      currentPhase: 5,
      conversation: [
        { role: 'user', content: 'Update Claim' },
        { role: 'assistant', content: 'Saved update' },
      ],
    });
    const callbacks = events();
    const { result } = renderHook(() =>
      useOnboardingLifecycle(undefined, false, 'session-1', callbacks),
    );
    await waitFor(() =>
      expect(result.current.session?.sessionId).toBe('session-1'),
    );
    await act(async () => {
      await result.current.refreshInterruptedSession();
    });
    expect(result.current.complete).toBe(true);
    expect(callbacks.onSessionUpdated).toHaveBeenLastCalledWith(
      expect.objectContaining({ currentPhase: 5 }),
    );
    expect(callbacks.onInterruptedRefresh).toHaveBeenCalledWith([
      { role: 'user', content: 'Update Claim' },
      { role: 'assistant', content: 'Saved update' },
    ]);
    expect(result.current.sessionError).toContain('Session refreshed.');
  });

  it('requires the typed entity name before abandoning and clears persisted association on success', async () => {
    vi.mocked(listOnboardingSessions).mockResolvedValue([
      { sessionId: 'session-1', status: 'ACTIVE', entityName: 'Claim' },
    ]);
    const callbacks = events();
    const { result } = renderHook(() =>
      useOnboardingLifecycle(undefined, false, undefined, callbacks),
    );
    await waitFor(() => expect(result.current.sessions).toHaveLength(1));
    act(() => result.current.requestAbandon(result.current.sessions[0]));
    act(() => result.current.setAbandonmentName('ClaimX'));
    await act(async () => {
      await result.current.confirmAbandon();
    });
    expect(abandonOnboardingSession).not.toHaveBeenCalled();
    act(() => result.current.setAbandonmentName(' Claim '));
    sessionStorage.setItem('service-onboarding-title:session-1', 'Claim title');
    sessionStorage.setItem('service-onboarding-context:session-1', 'new');
    sessionStorage.setItem('service-onboarding-session', 'session-1');
    await act(async () => {
      await result.current.confirmAbandon();
    });
    expect(abandonOnboardingSession).toHaveBeenCalledWith('session-1');
    expect(
      sessionStorage.getItem('service-onboarding-title:session-1'),
    ).toBeNull();
    expect(
      sessionStorage.getItem('service-onboarding-context:session-1'),
    ).toBeNull();
    expect(sessionStorage.getItem('service-onboarding-session')).toBeNull();
    expect(result.current.abandoningSession).toBeNull();
    expect(listOnboardingSessions).toHaveBeenCalledTimes(2);
  });

  it('pauses to history without discarding the context key', async () => {
    const callbacks = events();
    const { result } = renderHook(() =>
      useOnboardingLifecycle(undefined, false, 'session-1', callbacks),
    );
    await waitFor(() =>
      expect(result.current.session?.sessionId).toBe('session-1'),
    );
    sessionStorage.setItem('service-onboarding-session', 'session-1');
    sessionStorage.setItem('service-onboarding-context:session-1', 'storage');
    await act(async () => {
      await result.current.pause();
    });
    expect(pauseOnboardingSession).toHaveBeenCalledWith('session-1');
    expect(result.current.session).toBeNull();
    expect(result.current.showSessionHistory).toBe(true);
    expect(sessionStorage.getItem('service-onboarding-session')).toBeNull();
    expect(sessionStorage.getItem('service-onboarding-context:session-1')).toBe(
      'storage',
    );
  });
});
