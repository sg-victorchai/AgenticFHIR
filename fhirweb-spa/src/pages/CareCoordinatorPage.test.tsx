import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CareCoordinatorPage from './CareCoordinatorPage';
import { agentMissionService } from '../services/agentMissionService';

const identity = vi.hoisted(() => ({
  user: { id: 'user-123', name: 'Victor Chai' } as {
    id: string;
    name: string;
  } | null,
}));
vi.mock('react-redux', () => ({
  useSelector: (selector: (state: unknown) => unknown) =>
    selector({ auth: { user: identity.user } }),
}));
vi.mock('../contexts/FHIRContext', () => ({
  useFHIR: () => ({ client: null }),
}));
vi.mock('../hooks/useSSESubscription', () => ({
  useSSESubscription: () => ({
    isConnected: true,
    events: [
      { resourceType: 'System', action: 'connecte', resourceId: 'connection' },
      { resourceType: 'System', action: 'heartbeat', resourceId: 'heartbeat' },
      {
        resourceType: 'AgentInterventionRequest',
        action: 'create',
        resourceId: 'request',
      },
    ],
    disconnect: vi.fn(),
  }),
}));
vi.mock('../components/common/NotificationToast', () => ({
  NotificationContainer: ({
    events,
  }: {
    events: Array<{ resourceType: string }>;
  }) => (
    <div>
      {events.map((event) => (
        <span key={event.resourceType}>{event.resourceType} notification</span>
      ))}
    </div>
  ),
}));
vi.mock('../services/agentMissionService', () => ({
  agentMissionService: {
    getPersonaParameters: vi.fn().mockResolvedValue({
      params: [
        {
          id: 'minAge',
          label: 'Minimum Patient Age',
          type: 'integer',
          default: 45,
        },
      ],
      requiredContext: [],
    }),
    getPendingInterventions: vi.fn().mockResolvedValue([]),
    submitMission: vi
      .fn()
      .mockResolvedValue({ missionId: 'mission-1', status: 'COMPLETED' }),
  },
}));

afterEach(() => {
  cleanup();
  sessionStorage.removeItem('careCoordinatorActiveMissionId');
  identity.user = { id: 'user-123', name: 'Victor Chai' };
  vi.clearAllMocks();
});

describe('CareCoordinatorPage', () => {
  it('hides connection and heartbeat notifications and submits the current user ID', async () => {
    render(
      <MemoryRouter>
        <CareCoordinatorPage />
      </MemoryRouter>,
    );
    const delegator = screen.getByLabelText(/Delegated by/);
    expect(delegator).toHaveValue('Victor Chai (user-123)');
    expect(delegator).toHaveAttribute('readonly');
    expect(screen.queryByText('System notification')).toBeNull();
    expect(
      screen.getByText('AgentInterventionRequest notification'),
    ).toBeVisible();
    expect(await screen.findByText('Minimum Patient Age')).toBeVisible();
    expect(screen.getByDisplayValue('45')).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Submit Mission' }));
    await waitFor(() =>
      expect(agentMissionService.submitMission).toHaveBeenCalledWith(
        'diabetic-care-assessment-manager',
        expect.any(String),
        'user-123',
        expect.objectContaining({ delegatedBy: 'user-123', minAge: 45 }),
      ),
    );
  });

  it('prevents submission when the signed-in user is unavailable', () => {
    identity.user = null;
    render(
      <MemoryRouter>
        <CareCoordinatorPage />
      </MemoryRouter>,
    );
    expect(screen.getByLabelText(/Delegated by/)).toHaveValue('');
    expect(
      screen.getByRole('button', { name: 'Submit Mission' }),
    ).toBeDisabled();
  });
});
