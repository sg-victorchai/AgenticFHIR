import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CarePlanCrudPage from './CarePlanCrudPage';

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

describe('CarePlanCrudPage create and update lifecycle', () => {
  it('creates a CarePlan for the outlet patient with entered fields', async () => {
    render(<CarePlanCrudPage />);

    expect(
      screen.getByText('Creating new care plan for Ada L. (preferred)'),
    ).toBeVisible();
    fireEvent.change(screen.getByLabelText('Title *'), {
      target: { value: 'Mobility and strength plan' },
    });
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'Begin supervised walking and strength exercises.' },
    });
    fireEvent.change(screen.getByLabelText('Status *'), {
      target: { value: 'active' },
    });
    fireEvent.change(screen.getByLabelText('Intent *'), {
      target: { value: 'proposal' },
    });
    fireEvent.change(screen.getByLabelText('Start Date *'), {
      target: { value: '2026-12-15' },
    });
    fireEvent.change(screen.getByLabelText('End Date'), {
      target: { value: '2027-01-15' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Create Care Plan' }));

    await waitFor(() => expect(mocks.createResource).toHaveBeenCalledOnce());
    expect(mocks.useGetResourceByIdQuery).toHaveBeenCalledWith(
      { resourceType: 'CarePlan', id: '' },
      { skip: true },
    );
    expect(mocks.createResource).toHaveBeenCalledWith({
      resourceType: 'CarePlan',
      resource: expect.objectContaining({
        resourceType: 'CarePlan',
        status: 'active',
        intent: 'proposal',
        title: 'Mobility and strength plan',
        description: 'Begin supervised walking and strength exercises.',
        subject: {
          reference: 'Patient/patient-123',
          display: 'Ada L. (preferred)',
        },
        period: { start: '2026-12-15', end: '2027-01-15' },
      }),
    });
    expect(mocks.navigate).toHaveBeenCalledWith(
      '/patient/patient-123/careplan',
    );
  });

  it('loads and updates an existing CarePlan while preserving its patient subject', async () => {
    const existingCarePlan = {
      resourceType: 'CarePlan',
      id: 'careplan-456',
      status: 'active',
      intent: 'plan',
      title: 'Initial rehabilitation plan',
      description: 'Weekly supervised sessions.',
      subject: {
        reference: 'Patient/patient-123',
        display: 'Ada Lovelace',
      },
      period: { start: '2026-11-01', end: '2026-12-01' },
    };
    mocks.useParams.mockReturnValue({
      id: 'patient-123',
      resourceId: 'careplan-456',
    });
    mocks.useGetResourceByIdQuery.mockReturnValue({
      data: existingCarePlan,
      isLoading: false,
    });

    render(<CarePlanCrudPage />);

    expect(
      await screen.findByText('Initial rehabilitation plan'),
    ).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Care Plan' }));
    expect(screen.getByLabelText('Title *')).toHaveValue(
      'Initial rehabilitation plan',
    );
    expect(screen.getByLabelText('Description')).toHaveValue(
      'Weekly supervised sessions.',
    );
    expect(screen.getByLabelText('Status *')).toHaveValue('active');
    expect(screen.getByLabelText('Intent *')).toHaveValue('plan');
    expect(mocks.useGetResourceByIdQuery).toHaveBeenCalledWith(
      { resourceType: 'CarePlan', id: 'careplan-456' },
      { skip: false },
    );

    fireEvent.change(screen.getByLabelText('Title *'), {
      target: { value: 'Updated rehabilitation plan' },
    });
    fireEvent.change(screen.getByLabelText('End Date'), {
      target: { value: '2027-01-01' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Update Care Plan' }));

    await waitFor(() => expect(mocks.updateResource).toHaveBeenCalledOnce());
    expect(mocks.updateResource).toHaveBeenCalledWith({
      resourceType: 'CarePlan',
      id: 'careplan-456',
      resource: expect.objectContaining({
        resourceType: 'CarePlan',
        id: 'careplan-456',
        status: 'active',
        intent: 'plan',
        title: 'Updated rehabilitation plan',
        description: 'Weekly supervised sessions.',
        subject: {
          reference: 'Patient/patient-123',
          display: 'Ada Lovelace',
        },
        period: { start: '2026-11-01', end: '2027-01-01' },
      }),
    });
    expect(mocks.navigate).toHaveBeenCalledWith(
      '/patient/patient-123/careplan',
    );
  });
});
