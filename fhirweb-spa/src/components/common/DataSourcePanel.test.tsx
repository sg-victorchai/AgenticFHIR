import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DataSourcePanel from './DataSourcePanel';
import {
  getDataSource,
  listDataSources,
  saveDataSource,
} from '../../services/configuredAssetsService';

vi.mock('../../services/configuredAssetsService', () => ({
  getDataSource: vi.fn(async () => ({
    kind: 'INTERNAL',
    scope: 'INTERNAL',
    status: 'LIVE',
    schema: { name: 'fhir' },
  })),
  listDataSources: vi.fn(async () => [
    { identifier: 'payer-db', type: 'relational-jdbc', hasStaging: true },
  ]),
  getServiceCapabilities: vi.fn(async () => ({ canWriteAllTenants: false })),
  saveDataSource: vi.fn(async () => ({})),
  testDataSource: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('DataSourcePanel', () => {
  it('shows live settings without presenting a write action', async () => {
    render(<DataSourcePanel resourceType="Encounter" />);
    expect(await screen.findByText('Internal PostgreSQL')).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'Save to change set' }),
    ).toBeNull();
    expect(getDataSource).toHaveBeenCalledWith('Encounter', undefined);
  });

  it('saves an external source only within its selected change set', async () => {
    render(
      <DataSourcePanel resourceType="ClaimRequest" changeSetId="draft-1" />,
    );
    const picker = await screen.findByLabelText('Data source');
    expect(listDataSources).toHaveBeenCalled();
    fireEvent.change(picker, { target: { value: 'payer-db' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save to change set' }));
    await waitFor(() =>
      expect(saveDataSource).toHaveBeenCalledWith('ClaimRequest', 'draft-1', {
        appliesTo: 'TENANT',
        kind: 'REGISTERED',
        providerId: 'payer-db',
      }),
    );
  });
});
