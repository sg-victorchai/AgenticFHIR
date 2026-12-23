import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import EncounterCrudPage from './EncounterCrudPage';

const mocks = vi.hoisted(() => ({
  useParams: vi.fn(),
  useOutletContext: vi.fn(),
  useNavigate: vi.fn(),
  useGetResourceByIdQuery: vi.fn(),
  useCreateResourceMutation: vi.fn(),
  useUpdateResourceMutation: vi.fn(),
  useDeleteResourceMutation: vi.fn(),
  navigate: vi.fn(),
  createResource: vi.fn(),
  updateResource: vi.fn(),
  deleteResource: vi.fn(),
}));

vi.mock('react-router-dom', () => ({
  useParams: mocks.useParams,
  useOutletContext: mocks.useOutletContext,
  useNavigate: mocks.useNavigate,
}));

vi.mock('../../services/fhir/client', () => ({
  useGetResourceByIdQuery: mocks.useGetResourceByIdQuery,
  useCreateResourceMutation: mocks.useCreateResourceMutation,
  useUpdateResourceMutation: mocks.useUpdateResourceMutation,
  useDeleteResourceMutation: mocks.useDeleteResourceMutation,
}));

vi.mock('../../components/clinical/encounter/useEncounterReferences', () => ({
  useEncounterReferences: () => ({
    organizationOptions: [],
    conditionOptions: [],
    practitionerOptions: [],
  }),
}));

// Shape of an RTK Query mutation trigger result on success.
const succeeded = () =>
  Object.assign(Promise.resolve({ data: {} }), {
    unwrap: () => Promise.resolve({}),
  });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.createResource.mockImplementation(succeeded);
  mocks.updateResource.mockImplementation(succeeded);
  mocks.deleteResource.mockImplementation(succeeded);
  mocks.useParams.mockReturnValue({ id: 'patient-123' });
  mocks.useOutletContext.mockReturnValue({
    patient: {
      name: [
        { text: 'Ada L. (preferred)', given: ['Ada'], family: 'Lovelace' },
      ],
    },
    patientId: 'patient-123',
  });
  mocks.useNavigate.mockReturnValue(mocks.navigate);
  mocks.useGetResourceByIdQuery.mockReturnValue({
    data: undefined,
    isLoading: false,
  });
  mocks.useCreateResourceMutation.mockReturnValue([
    mocks.createResource,
    { isLoading: false },
  ]);
  mocks.useUpdateResourceMutation.mockReturnValue([
    mocks.updateResource,
    { isLoading: false },
  ]);
  mocks.useDeleteResourceMutation.mockReturnValue([
    mocks.deleteResource,
    { isLoading: false },
  ]);
});

describe('EncounterCrudPage outlet context', () => {
  it('uses the nested patient resource to initialize the subject display', () => {
    render(<EncounterCrudPage />);

    expect(
      screen.getByText('Creating new encounter for Ada L. (preferred)'),
    ).toBeVisible();
    expect(screen.getByLabelText('Patient')).toHaveValue('Ada L. (preferred)');
    expect(mocks.useGetResourceByIdQuery).toHaveBeenCalledWith(
      { resourceType: 'Encounter', id: '' },
      { skip: true },
    );
  });

  it('creates an Encounter with the outlet patient subject before navigating', async () => {
    render(<EncounterCrudPage />);

    screen.getByLabelText('Encounter Type');
    const form = screen
      .getByRole('button', { name: 'Create Encounter' })
      .closest('form');
    expect(form).not.toBeNull();
    fireEvent.submit(form!);

    await vi.waitFor(() => expect(mocks.createResource).toHaveBeenCalledOnce());
    expect(mocks.createResource).toHaveBeenCalledWith({
      resourceType: 'Encounter',
      resource: expect.objectContaining({
        resourceType: 'Encounter',
        subject: {
          reference: 'Patient/patient-123',
          display: 'Ada L. (preferred)',
        },
      }),
    });
    expect(mocks.navigate).toHaveBeenCalledWith(
      '/patient/patient-123/encounter',
    );
  });
});
