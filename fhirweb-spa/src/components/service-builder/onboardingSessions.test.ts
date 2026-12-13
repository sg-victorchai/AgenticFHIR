import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createOnboardingSession,
  getOnboardingSession,
} from '../../services/configuredAssetsService';
import {
  resumeOnboardingSession,
  startOnboardingSession,
} from './onboardingSessions';

vi.mock('../../services/configuredAssetsService', () => ({
  createOnboardingSession: vi.fn(),
  getOnboardingSession: vi.fn(),
}));
beforeEach(() => {
  sessionStorage.clear();
  vi.resetAllMocks();
});
describe('onboarding session actions', () => {
  it('keeps storage launch payload and stage defaults', async () => {
    vi.mocked(createOnboardingSession).mockResolvedValue({
      sessionId: 's',
      status: 'ACTIVE',
      serviceChangeSetId: 'set',
    });
    const result = await startOnboardingSession({
      entityName: 'Claim',
      entrySkill: 'fhir4java-map-entity-storage',
      setupTitle: 'Storage setup',
    });
    expect(createOnboardingSession).toHaveBeenCalledWith({
      entityName: 'Claim',
      entrySkill: 'fhir4java-map-entity-storage',
      title: 'Storage setup',
    });
    expect(result.phase).toBe(3);
    expect(result.session.serviceChangeSetId).toBe('set');
    expect(sessionStorage.getItem('service-onboarding-title:s')).toBe(
      'Storage setup',
    );
    expect(sessionStorage.getItem('service-onboarding-context:s')).toBe(
      'storage',
    );
  });
  it('resumes stored context and preserves server transcript order', async () => {
    sessionStorage.setItem('service-onboarding-context:s', 'reconcile');
    vi.mocked(getOnboardingSession).mockResolvedValue({
      sessionId: 's',
      status: 'ACTIVE',
      entrySkill: 'fhir4java-model-resource-entity',
      conversation: [
        { role: 'user', content: 'First' },
        { role: 'assistant', content: 'Second' },
      ],
    });
    const result = await resumeOnboardingSession('s');
    expect(result.messages.map((message) => message.content)).toEqual([
      'First',
      'Second',
    ]);
    expect(sessionStorage.getItem('service-onboarding-context:s')).toBe(
      'reconcile',
    );
    expect(sessionStorage.getItem('service-onboarding-session')).toBe('s');
  });
  it('does not write storage when session creation fails', async () => {
    vi.mocked(createOnboardingSession).mockRejectedValue(
      new Error('Unavailable'),
    );
    await expect(startOnboardingSession()).rejects.toThrow('Unavailable');
    expect(sessionStorage.length).toBe(0);
  });
});
