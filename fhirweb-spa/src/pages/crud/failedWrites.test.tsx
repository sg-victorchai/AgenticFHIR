import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CarePlanCrudPage from './CarePlanCrudPage';
import EncounterCrudPage from './EncounterCrudPage';
import MedicationRequestCrudPage from './MedicationRequestCrudPage';
import ObservationCrudPage from './ObservationCrudPage';

const mocks = vi.hoisted(() => ({
  useParams: vi.fn(),
  useOutletContext: vi.fn(),
  useGetResourceByIdQuery: vi.fn(),
  navigate: vi.fn(),
  write: vi.fn(),
}));

vi.mock('react-router-dom', () => ({
  useParams: mocks.useParams,
  useOutletContext: mocks.useOutletContext,
  useNavigate: () => mocks.navigate,
}));

vi.mock('../../services/fhir/client', () => ({
  useGetResourceByIdQuery: mocks.useGetResourceByIdQuery,
  useCreateResourceMutation: () => [mocks.write, { isLoading: false }],
  useUpdateResourceMutation: () => [mocks.write, { isLoading: false }],
  useDeleteResourceMutation: () => [mocks.write, { isLoading: false }],
}));

vi.mock('../../components/clinical/encounter/useEncounterReferences', () => ({
  useEncounterReferences: () => ({
    organizationOptions: [],
    conditionOptions: [],
    practitionerOptions: [],
  }),
}));

const REASON = 'Access denied by policy';
const error = {
  status: 403,
  data: {
    resourceType: 'OperationOutcome',
    issue: [{ severity: 'error', diagnostics: REASON }],
  },
};

// An RTK Query mutation trigger never rejects when awaited: it resolves to
// { error }. Only .unwrap() turns a failure into a rejection.
const failedMutation = () =>
  Object.assign(Promise.resolve({ error }), {
    unwrap: () => Promise.reject(error),
  });

const alertSpy = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('alert', alertSpy);
  mocks.write.mockImplementation(failedMutation);
  mocks.useOutletContext.mockReturnValue({
    patient: { name: [{ text: 'Test Patient' }] },
    patientId: 'patient-123',
  });
});

const pages = [
  ['CarePlan', CarePlanCrudPage, 'Delete care plan'],
  ['Encounter', EncounterCrudPage, 'Delete encounter'],
  ['MedicationRequest', MedicationRequestCrudPage, 'Delete medication request'],
  ['Observation', ObservationCrudPage, 'Delete observation'],
] as const;

const openExisting = (resourceType: string) => {
  mocks.useParams.mockReturnValue({ id: 'patient-123', resourceId: 'r-1' });
  const data = {
    resourceType,
    id: 'r-1',
    status: 'active',
    subject: { reference: 'Patient/patient-123' },
  };
  mocks.useGetResourceByIdQuery.mockReturnValue({ data, isLoading: false });
};

const openNew = () => {
  mocks.useParams.mockReturnValue({ id: 'patient-123' });
  mocks.useGetResourceByIdQuery.mockReturnValue({
    data: undefined,
    isLoading: false,
  });
};

const submitForm = (container: HTMLElement) =>
  fireEvent.submit(container.querySelector('form')!);

const expectFailureReported = async () => {
  await waitFor(() => {
    const alerted = alertSpy.mock.calls.some(([msg]) =>
      String(msg).includes(REASON),
    );
    expect(alerted || screen.queryByText(new RegExp(REASON))).toBeTruthy();
  });
  expect(mocks.navigate).not.toHaveBeenCalled();
};

describe.each(pages)('%s failed writes', (resourceType, Page, confirmLabel) => {
  it('reports a failed create and stays on the form', async () => {
    openNew();
    const { container } = render(<Page />);

    submitForm(container);

    await expectFailureReported();
  });

  it('reports a failed update and stays on the form', async () => {
    openExisting(resourceType);
    const { container } = render(<Page />);
    fireEvent.click(screen.getAllByRole('button', { name: /^Edit/ })[0]);

    submitForm(container);

    await expectFailureReported();
  });

  it('reports a failed delete and stays on the record', async () => {
    openExisting(resourceType);
    render(<Page />);
    fireEvent.click(screen.getAllByRole('button', { name: /^Edit/ })[0]);
    fireEvent.click(screen.getAllByRole('button', { name: /delete/i })[0]);

    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: confirmLabel,
      }),
    );

    await expectFailureReported();
  });
});
