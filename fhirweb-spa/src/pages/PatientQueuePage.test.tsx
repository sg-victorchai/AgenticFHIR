import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PatientQueuePage from './PatientQueuePage';

const mocks = vi.hoisted(() => ({
  role: 'clinician',
  location: { id: '', status: '' },
  write: vi.fn(),
  navigate: vi.fn(),
  refetch: vi.fn(),
}));

vi.mock('react-redux', () => ({
  useSelector: (select: (state: unknown) => unknown) =>
    select({
      ui: { role: mocks.role },
      auth: { user: { id: 'u-1', name: 'Test User' } },
    }),
}));

vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useNavigate: () => mocks.navigate,
}));

vi.mock('../components/clinical/AiConsultPatientPicker', () => ({
  default: () => null,
}));

vi.mock('../services/fhir/client', () => ({
  useGetTodayEncountersQuery: () => ({
    data: {
      resourceType: 'Bundle',
      entry: [
        {
          resource: {
            resourceType: 'Encounter',
            id: 'enc-1',
            status: 'in-progress',
            subject: { reference: 'Patient/patient-123' },
            actualPeriod: { start: new Date().toLocaleDateString('en-CA') },
            location: [
              {
                location: { identifier: { value: mocks.location.id } },
                status: mocks.location.status,
              },
            ],
          },
        },
      ],
    },
    isLoading: false,
    error: undefined,
    refetch: mocks.refetch,
  }),
  useGetPatientQuery: () => ({ data: undefined, isLoading: false }),
  useUpdateResourceMutation: () => [mocks.write, { isLoading: false }],
}));

const REASON = 'Access denied by policy';
const error = {
  status: 403,
  data: {
    resourceType: 'OperationOutcome',
    issue: [{ severity: 'error', diagnostics: REASON }],
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  mocks.write.mockImplementation(() =>
    Object.assign(Promise.resolve({ error }), {
      unwrap: () => Promise.reject(error),
    }),
  );
});

const renderQueue = () =>
  render(
    <MemoryRouter>
      <PatientQueuePage />
    </MemoryRouter>,
  );

describe('PatientQueuePage failed writes', () => {
  it('reports a failed start of consult and stays on the queue', async () => {
    mocks.location = { id: 'in-consultation', status: 'planned' };
    renderQueue();

    fireEvent.click(screen.getAllByRole('button', { name: 'Consult' })[0]);

    expect(await screen.findByRole('alert')).toHaveTextContent(REASON);
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('reports a failed queue action', async () => {
    mocks.location = { id: 'medication', status: 'planned' };
    renderQueue();

    fireEvent.click(screen.getAllByRole('button', { name: 'Dispense' })[0]);

    expect(await screen.findByRole('alert')).toHaveTextContent(REASON);
  });
});
