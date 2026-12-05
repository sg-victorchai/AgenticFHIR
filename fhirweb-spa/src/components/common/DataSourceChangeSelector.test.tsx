import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DataSourceChangeSelector from './DataSourceChangeSelector';
import {
  createServiceChangeSet,
  getServiceChangeSet,
  listServiceChangeSets,
} from '../../services/serviceChangeSetService';

vi.mock('../../services/serviceChangeSetService', () => ({
  listServiceChangeSets: vi.fn(),
  getServiceChangeSet: vi.fn(),
  createServiceChangeSet: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('data source onboarding set selection', () => {
  it('prioritizes an existing storage change and opens it without creating a set', async () => {
    vi.mocked(listServiceChangeSets).mockResolvedValueOnce([
      {
        serviceChangeSetId: 'other',
        title: 'Other draft',
        status: 'DRAFT',
        permissions: { canEdit: true },
      },
      {
        serviceChangeSetId: 'existing',
        title: 'Existing draft',
        status: 'DRAFT',
        permissions: { canEdit: true },
      },
      {
        serviceChangeSetId: 'readonly',
        title: 'Read only',
        status: 'DRAFT',
        permissions: { canEdit: false },
      },
    ] as never);
    vi.mocked(getServiceChangeSet).mockImplementation(
      async (id) =>
        ({
          data: {
            serviceChangeSetId: id,
            items:
              id === 'existing'
                ? [
                    {
                      type: 'STORAGE_BINDING',
                      key: 'tenant:default:PurchaseOrder',
                      action: 'CREATE',
                    },
                  ]
                : [],
          },
        }) as never,
    );
    const select = vi.fn();
    render(
      <DataSourceChangeSelector
        resourceType="PurchaseOrder"
        onSelect={select}
        onCancel={vi.fn()}
      />,
    );
    const match = await screen.findByText(
      /Existing draft.*Existing data source change/,
    );
    const row = match.closest('li')!;
    expect(row.parentElement?.firstElementChild).toBe(row);
    expect(screen.queryByText(/Read only/)).toBeNull();
    fireEvent.click(within(row).getByRole('button', { name: 'Use this set' }));
    expect(select).toHaveBeenCalledWith('existing');
    expect(createServiceChangeSet).not.toHaveBeenCalled();
  });
  it('creates a new set only when explicitly requested', async () => {
    vi.mocked(listServiceChangeSets).mockResolvedValueOnce([]);
    vi.mocked(createServiceChangeSet).mockResolvedValueOnce({
      data: { serviceChangeSetId: 'new-set' },
    } as never);
    const select = vi.fn();
    render(
      <DataSourceChangeSelector
        resourceType="PurchaseOrder"
        onSelect={select}
        onCancel={vi.fn()}
      />,
    );
    expect(
      await screen.findByText('No editable draft sets are available.'),
    ).toBeVisible();
    expect(createServiceChangeSet).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('New onboarding set name'), {
      target: { value: 'Storage update' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create and use set' }));
    await waitFor(() => expect(select).toHaveBeenCalledWith('new-set'));
    expect(createServiceChangeSet).toHaveBeenCalledWith('Storage update');
  });
  it('does not present creation when the draft list cannot be loaded', async () => {
    vi.mocked(listServiceChangeSets).mockRejectedValueOnce(
      new Error('Access denied'),
    );
    render(
      <DataSourceChangeSelector
        resourceType="PurchaseOrder"
        onSelect={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Access denied');
    expect(
      screen.queryByRole('button', { name: 'Create and use set' }),
    ).toBeNull();
  });
});
