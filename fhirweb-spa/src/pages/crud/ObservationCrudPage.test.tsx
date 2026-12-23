import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ObservationCrudPage from './ObservationCrudPage';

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

describe('ObservationCrudPage characterization', () => {
  it('creates a quantity Observation for the outlet patient', async () => {
    render(<ObservationCrudPage />);

    expect(
      screen.getByText('Creating new observation for Ada L. (preferred)'),
    ).toBeVisible();
    expect(mocks.useGetResourceByIdQuery).toHaveBeenCalledWith(
      { resourceType: 'Observation', id: '' },
      { skip: true },
    );

    fireEvent.change(screen.getByLabelText('Display Name *'), {
      target: { value: 'Blood Pressure' },
    });
    fireEvent.change(screen.getByLabelText('Code'), {
      target: { value: '8480-6' },
    });
    fireEvent.change(screen.getByLabelText('Value *'), {
      target: { value: '120' },
    });
    fireEvent.change(screen.getByLabelText('Display Unit'), {
      target: { value: 'mmHg' },
    });
    fireEvent.change(screen.getByLabelText('Effective Date/Time *'), {
      target: { value: '2026-12-13T10:15' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create Observation' }));

    await waitFor(() => expect(mocks.createResource).toHaveBeenCalledOnce());
    expect(mocks.createResource).toHaveBeenCalledWith({
      resourceType: 'Observation',
      resource: expect.objectContaining({
        resourceType: 'Observation',
        status: 'final',
        code: {
          coding: [
            {
              system: 'http://loinc.org',
              code: '8480-6',
              display: 'Blood Pressure',
            },
          ],
          text: 'Blood Pressure',
        },
        subject: {
          reference: 'Patient/patient-123',
          display: 'Ada L. (preferred)',
        },
        valueQuantity: {
          value: 120,
          unit: 'mmHg',
          system: 'http://unitsofmeasure.org',
          code: 'mmHg',
        },
        effectiveDateTime: new Date('2026-12-13T10:15').toISOString(),
      }),
    });
    expect(mocks.navigate).toHaveBeenCalledWith(
      '/patient/patient-123/observation',
    );
  });

  it('loads and updates an existing quantity Observation', async () => {
    const existingObservation = {
      resourceType: 'Observation',
      id: 'observation-456',
      status: 'final',
      code: {
        coding: [
          {
            system: 'http://loinc.org',
            code: '8480-6',
            display: 'Blood Pressure',
          },
        ],
        text: 'Blood Pressure',
      },
      subject: {
        reference: 'Patient/patient-123',
        display: 'Ada Lovelace',
      },
      effectiveDateTime: '2026-12-12T08:30:00.000Z',
      valueQuantity: {
        value: 118,
        unit: 'mmHg',
        system: 'http://unitsofmeasure.org',
        code: 'mmHg',
      },
    };
    mocks.useParams.mockReturnValue({
      id: 'patient-123',
      resourceId: 'observation-456',
    });
    mocks.useGetResourceByIdQuery.mockReturnValue({
      data: existingObservation,
      isLoading: false,
    });

    render(<ObservationCrudPage />);

    expect(await screen.findByText('Blood Pressure')).toBeVisible();
    expect(mocks.useGetResourceByIdQuery).toHaveBeenCalledWith(
      { resourceType: 'Observation', id: 'observation-456' },
      { skip: false },
    );
    fireEvent.click(screen.getAllByRole('button', { name: 'Edit' })[0]);
    expect(screen.getByLabelText('Value *')).toHaveValue(118);
    expect(screen.getByLabelText('Display Unit')).toHaveValue('mmHg');

    fireEvent.change(screen.getByLabelText('Value *'), {
      target: { value: '121' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Update Observation' }));

    await waitFor(() => expect(mocks.updateResource).toHaveBeenCalledOnce());
    expect(mocks.updateResource).toHaveBeenCalledWith({
      resourceType: 'Observation',
      id: 'observation-456',
      resource: expect.objectContaining({
        resourceType: 'Observation',
        id: 'observation-456',
        status: 'final',
        subject: {
          reference: 'Patient/patient-123',
          display: 'Ada Lovelace',
        },
        valueQuantity: expect.objectContaining({ value: 121, unit: 'mmHg' }),
      }),
    });
    expect(mocks.navigate).toHaveBeenCalledWith(
      '/patient/patient-123/observation',
    );
  });

  it('pauses the detail query while deleting before navigating away', async () => {
    let finishDelete: (() => void) | undefined;
    mocks.useParams.mockReturnValue({
      id: 'patient-123',
      resourceId: 'observation-456',
    });
    mocks.useGetResourceByIdQuery.mockReturnValue({
      data: {
        resourceType: 'Observation',
        id: 'observation-456',
        status: 'final',
        code: { text: 'Regression observation' },
        subject: { reference: 'Patient/patient-123' },
        effectiveDateTime: '2026-12-15T00:00:00.000Z',
        valueString: 'test value',
      },
      isLoading: false,
    });
    mocks.deleteResource.mockImplementation(() => {
      const pending = new Promise<void>((resolve) => {
        finishDelete = resolve;
      });
      return Object.assign(pending, { unwrap: () => pending });
    });

    render(<ObservationCrudPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete observation' }));

    await waitFor(() => {
      expect(mocks.useGetResourceByIdQuery).toHaveBeenLastCalledWith(
        { resourceType: 'Observation', id: 'observation-456' },
        { skip: true },
      );
    });
    expect(mocks.deleteResource).toHaveBeenCalledWith({
      resourceType: 'Observation',
      id: 'observation-456',
    });

    finishDelete?.();
    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith(
        '/patient/patient-123/observation',
      ),
    );
  });
});
