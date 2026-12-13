import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ResourceRecordDialog } from './ResourceRecordDialog';

const mocks = vi.hoisted(() => ({
  fetchResource: vi.fn(),
  updateResource: vi.fn(),
  resource: {
    resourceType: 'Observation',
    id: 'obs-1',
    status: 'final',
    meta: { lastUpdated: '2026-12-13T10:00:00.000Z' },
  },
}));

vi.mock('../../services/fhir/client', () => ({
  useLazyGetResourceByIdQuery: () => [
    mocks.fetchResource,
    { data: mocks.resource, isFetching: false, isError: false },
  ],
  useUpdateResourceMutation: () => [
    mocks.updateResource,
    { isLoading: false },
  ],
}));

const renderDialog = (resourceActions?: {
  allowEdit?: boolean;
  editableResourceIds?: string[];
  editableSince?: string;
}) =>
  render(
    <ResourceRecordDialog
      resourceType="Observation"
      resourceId="obs-1"
      resourceActions={resourceActions}
      onClose={vi.fn()}
    />,
  );

describe('ResourceRecordDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.updateResource.mockResolvedValue({ data: mocks.resource });
  });

  it('does not allow editing when the resource is outside the editable scope', () => {
    renderDialog({
      allowEdit: true,
      editableSince: '2026-12-13T10:00:01.000Z',
    });

    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(
      screen.queryByText('Created or updated in this conversation'),
    ).toBeNull();
  });

  it('allows editing when the resource ID is explicitly editable', () => {
    renderDialog({ allowEdit: true, editableResourceIds: ['obs-1'] });

    expect(screen.getByRole('button', { name: 'Edit' })).toBeTruthy();
    expect(
      screen.getByText('Created or updated in this conversation'),
    ).toBeTruthy();
  });

  it('fetches the record, updates it, then fetches it again after save', async () => {
    renderDialog({ allowEdit: true, editableResourceIds: ['Observation/obs-1'] });

    await waitFor(() =>
      expect(mocks.fetchResource).toHaveBeenCalledWith({
        resourceType: 'Observation',
        id: 'obs-1',
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(mocks.updateResource).toHaveBeenCalledWith({
        resourceType: 'Observation',
        id: 'obs-1',
        resource: mocks.resource,
      }),
    );
    await waitFor(() =>
      expect(mocks.fetchResource).toHaveBeenCalledTimes(2),
    );
    expect(
      screen.getByText('Changes saved to the patient record.'),
    ).toBeTruthy();
  });

  it('shows the mapped server error when saving fails', async () => {
    mocks.updateResource.mockResolvedValue({
      error: {
        data: {
          resourceType: 'OperationOutcome',
          issue: [{ diagnostics: 'Permission denied' }],
        },
      },
    });
    renderDialog({ allowEdit: true, editableResourceIds: ['obs-1'] });

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Permission denied')).toBeTruthy();
    expect(mocks.fetchResource).toHaveBeenCalledTimes(1);
  });
});