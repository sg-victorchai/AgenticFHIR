import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ServiceOnboarding from '../common/ServiceOnboarding';
import {
  createOnboardingSession,
  getOnboardingSession,
  sendOnboardingMessage,
  streamOnboardingSession,
} from '../../services/configuredAssetsService';

vi.mock('../../services/configuredAssetsService', () => ({
  abandonOnboardingSession: vi.fn(),
  createOnboardingSession: vi.fn(),
  getOnboardingSession: vi.fn(),
  listOnboardingSessions: vi.fn().mockResolvedValue([]),
  pauseOnboardingSession: vi.fn(),
  sendOnboardingMessage: vi.fn(),
  streamOnboardingSession: vi.fn(),
}));
vi.mock('../../services/serviceChangeSetService', () => ({
  getServiceChangeSet: vi.fn().mockResolvedValue({ data: { items: [] } }),
  listServiceChangeSets: vi.fn().mockResolvedValue([]),
}));
const props = {
  onBack: vi.fn(),
  onViewAsset: vi.fn(),
  onAddBusinessRules: vi.fn(),
  onBackToAsset: vi.fn(),
  onStartAnotherUpdate: vi.fn(),
  onOpenChangeSet: vi.fn(),
};

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  vi.mocked(createOnboardingSession).mockResolvedValue({
    sessionId: 'session-1',
    status: 'ACTIVE',
    serviceChangeSetId: 'set-1',
  });
  vi.mocked(getOnboardingSession).mockResolvedValue({
    sessionId: 'session-1',
    status: 'ACTIVE',
    serviceChangeSetId: 'set-1',
    currentPhase: 2,
    entrySkill: 'fhir4java-model-resource-entity',
    conversation: [],
  });
  vi.mocked(streamOnboardingSession).mockImplementation(
    (_id, onEvent, signal) => {
      onEvent({ type: 'connected', data: '' });
      return new Promise<void>((resolve) =>
        signal?.addEventListener('abort', () => resolve(), { once: true }),
      );
    },
  );
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('onboarding lifecycle characterization', () => {
  it('preserves launch payload, session title/context keys and aborts keepalive on unmount', async () => {
    const { unmount } = render(
      <ServiceOnboarding
        {...props}
        startImmediately
        launch={{
          entityName: 'Claim',
          setupTitle: 'Claims setup',
          context: 'new',
        }}
      />,
    );
    await waitFor(() => expect(streamOnboardingSession).toHaveBeenCalledOnce());
    expect(createOnboardingSession).toHaveBeenCalledWith({
      entityName: 'Claim',
      title: 'Claims setup',
      entrySkill: 'fhir4java-model-resource-entity',
    });
    expect(sessionStorage.getItem('service-onboarding-session')).toBe(
      'session-1',
    );
    expect(sessionStorage.getItem('service-onboarding-title:session-1')).toBe(
      'Claims setup',
    );
    expect(sessionStorage.getItem('service-onboarding-context:session-1')).toBe(
      'new',
    );
    const signal = vi.mocked(streamOnboardingSession).mock.calls[0][2];
    unmount();
    expect(signal?.aborted).toBe(true);
  });

  it('resumes visible transcript and local draft, keeping the current composer storage contract', async () => {
    localStorage.setItem(
      'service-onboarding-draft:session-1',
      'Recovered draft',
    );
    vi.mocked(getOnboardingSession).mockResolvedValueOnce({
      sessionId: 'session-1',
      status: 'ACTIVE',
      currentPhase: 2,
      conversation: [
        { role: 'user', content: 'Original request' },
        {
          role: 'assistant',
          content: [
            { type: 'text', text: 'Saved answer' },
          ] as unknown as string,
        },
      ],
    });
    render(<ServiceOnboarding {...props} initialSessionId="session-1" />);
    expect(await screen.findByText('Saved answer')).toBeInTheDocument();
    expect(screen.getByText('Original request')).toBeInTheDocument();
    const composer = screen.getByRole('textbox', { name: 'Type your message' });
    expect(composer).toHaveValue('Recovered draft');
    fireEvent.change(composer, { target: { value: 'Edited draft' } });
    expect(sessionStorage.getItem('service-onboarding-draft:session-1')).toBe(
      'Edited draft',
    );
  });

  it('preserves assistant token messages and aborts the active turn on unmount', async () => {
    vi.mocked(sendOnboardingMessage).mockImplementation(
      (_id, _message, onEvent, signal) => {
        onEvent({ type: 'token', data: 'First answer' });
        onEvent({ type: 'token', data: 'Second answer' });
        return new Promise<void>((resolve) =>
          signal?.addEventListener('abort', () => resolve(), { once: true }),
        );
      },
    );
    const { unmount } = render(
      <ServiceOnboarding {...props} initialSessionId="session-1" />,
    );
    const composer = await screen.findByRole('textbox', {
      name: 'Type your message',
    });
    await waitFor(() => expect(composer).toBeEnabled());
    fireEvent.change(composer, { target: { value: 'Please update' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(await screen.findByText('Second answer')).toBeInTheDocument();
    expect(screen.getByText('First answer')).toBeInTheDocument();
    expect(
      localStorage.getItem('service-onboarding-draft:session-1'),
    ).toBeNull();
    const signal = vi.mocked(sendOnboardingMessage).mock.calls[0][3];
    unmount();
    expect(signal?.aborted).toBe(true);
  });
});
