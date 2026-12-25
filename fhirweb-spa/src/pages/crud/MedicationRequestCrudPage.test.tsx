import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import MedicationRequestCrudPage from './MedicationRequestCrudPage';

const mocks = vi.hoisted(() => ({
  useParams: vi.fn(),
  useOutletContext: vi.fn(),
  useNavigate: vi.fn(),
  useGetResourceByIdQuery: vi.fn(),
  useCreateResourceMutation: vi.fn(),
  useUpdateResourceMutation: vi.fn(),
  useDeleteResourceMutation: vi.fn(),
  createResource: vi.fn(),
  updateResource: vi.fn(),
  deleteResource: vi.fn(),
  navigate: vi.fn(),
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

const patient = {
  name: [{ text: 'Ada L. (preferred)', given: ['Ada'], family: 'Lovelace' }],
};

// Shape of an RTK Query mutation trigger result on success.
const succeeded = () =>
  Object.assign(Promise.resolve({ data: {} }), {
    unwrap: () => Promise.resolve({}),
  });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.useParams.mockReturnValue({ id: 'patient-123' });
  mocks.useOutletContext.mockReturnValue({ patient, patientId: 'patient-123' });
  mocks.useNavigate.mockReturnValue(mocks.navigate);
  mocks.useGetResourceByIdQuery.mockReturnValue({
    data: undefined,
    isLoading: false,
  });
  mocks.createResource.mockImplementation(succeeded);
  mocks.updateResource.mockImplementation(succeeded);
  mocks.deleteResource.mockImplementation(succeeded);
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

describe('MedicationRequestCrudPage mutations', () => {
  it('creates a medication request with the patient, medication, and dosage values', async () => {
    render(<MedicationRequestCrudPage />);

    expect(
      screen.getByText(
        'Creating new medication request for Ada L. (preferred)',
      ),
    ).toBeVisible();

    fireEvent.change(screen.getByLabelText('Medication Name *'), {
      target: { value: 'Amoxicillin 500 mg' },
    });
    fireEvent.change(screen.getByLabelText('RxNorm Code'), {
      target: { value: '723' },
    });
    fireEvent.change(screen.getByLabelText('Display Name'), {
      target: { value: 'Amoxicillin 500 MG Oral Tablet' },
    });
    fireEvent.change(screen.getByLabelText('Dosage Instructions *'), {
      target: { value: 'Take one tablet by mouth three times daily.' },
    });
    fireEvent.change(screen.getByLabelText('Frequency'), {
      target: { value: '3' },
    });
    fireEvent.change(screen.getByLabelText('Period'), {
      target: { value: '2' },
    });
    fireEvent.change(screen.getByLabelText('Period Unit'), {
      target: { value: 'h' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Create Medication Request' }),
    );

    await waitFor(() => expect(mocks.createResource).toHaveBeenCalledOnce());
    expect(mocks.useGetResourceByIdQuery).toHaveBeenCalledWith(
      { resourceType: 'MedicationRequest', id: '' },
      { skip: true },
    );
    expect(mocks.createResource).toHaveBeenCalledWith({
      resourceType: 'MedicationRequest',
      resource: expect.objectContaining({
        resourceType: 'MedicationRequest',
        status: 'active',
        intent: 'order',
        subject: {
          reference: 'Patient/patient-123',
          display: 'Ada L. (preferred)',
        },
        medication: {
          concept: {
            coding: [
              {
                system: 'http://www.nlm.nih.gov/research/umls/rxnorm',
                code: '723',
                display: 'Amoxicillin 500 MG Oral Tablet',
              },
            ],
            text: 'Amoxicillin 500 mg',
          },
        },
        dosageInstruction: [
          {
            text: 'Take one tablet by mouth three times daily.',
            timing: {
              repeat: { frequency: 3, period: 2, periodUnit: 'h' },
            },
          },
        ],
      }),
    });
    expect(mocks.navigate).toHaveBeenCalledWith(
      '/patient/patient-123/medication',
    );
  });

  it('updates an existing request while preserving its patient and medication values', async () => {
    const existingRequest = {
      resourceType: 'MedicationRequest',
      id: 'medication-request-456',
      status: 'active',
      intent: 'order',
      subject: {
        reference: 'Patient/patient-123',
        display: 'Ada Lovelace',
      },
      authoredOn: '2026-12-01T10:00:00.000Z',
      medication: {
        concept: {
          coding: [
            {
              system: 'http://www.nlm.nih.gov/research/umls/rxnorm',
              code: '723',
              display: 'Amoxicillin 500 MG Oral Tablet',
            },
          ],
          text: 'Amoxicillin 500 mg',
        },
      },
      dosageInstruction: [
        {
          text: 'Take one tablet by mouth twice daily.',
          timing: { repeat: { frequency: 2, period: 1, periodUnit: 'd' } },
        },
      ],
    };
    mocks.useParams.mockReturnValue({
      id: 'patient-123',
      resourceId: 'medication-request-456',
    });
    mocks.useGetResourceByIdQuery.mockReturnValue({
      data: existingRequest,
      isLoading: false,
    });

    render(<MedicationRequestCrudPage />);

    fireEvent.click(
      await screen.findByRole('button', { name: 'Edit Medication Request' }),
    );
    expect(screen.getByLabelText('Medication Name *')).toHaveValue(
      'Amoxicillin 500 mg',
    );
    expect(screen.getByLabelText('Dosage Instructions *')).toHaveValue(
      'Take one tablet by mouth twice daily.',
    );
    fireEvent.change(screen.getByLabelText('Dosage Instructions *'), {
      target: { value: 'Take one tablet by mouth once daily.' },
    });
    fireEvent.change(screen.getByLabelText('Frequency'), {
      target: { value: '1' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Update Medication Request' }),
    );

    await waitFor(() => expect(mocks.updateResource).toHaveBeenCalledOnce());
    expect(mocks.useGetResourceByIdQuery).toHaveBeenCalledWith(
      { resourceType: 'MedicationRequest', id: 'medication-request-456' },
      { skip: false },
    );
    expect(mocks.updateResource).toHaveBeenCalledWith({
      resourceType: 'MedicationRequest',
      id: 'medication-request-456',
      resource: expect.objectContaining({
        resourceType: 'MedicationRequest',
        id: 'medication-request-456',
        subject: existingRequest.subject,
        medication: existingRequest.medication,
        dosageInstruction: [
          {
            text: 'Take one tablet by mouth once daily.',
            timing: { repeat: { frequency: 1, period: 1, periodUnit: 'd' } },
          },
        ],
      }),
    });
    expect(mocks.navigate).toHaveBeenCalledWith(
      '/patient/patient-123/medication',
    );
  });
});
