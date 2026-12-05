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
  it('preserves the selected schema when saving an existing draft again', async () => {
    vi.mocked(getDataSource).mockResolvedValueOnce({
      kind: 'INTERNAL',
      scope: 'TENANT_OVERRIDE',
      status: 'DRAFT',
      schema: { name: 'operationdata', type: 'shared' },
      availableSchemas: [
        {
          name: 'operationdata',
          label: 'Operational Data',
          category: 'operational',
        },
      ],
    });
    render(
      <DataSourcePanel resourceType="PurchaseOrder" changeSetId="draft-1" />,
    );
    expect(await screen.findByLabelText('Schema')).toHaveValue('operationdata');
    fireEvent.click(screen.getByRole('button', { name: 'Save to change set' }));
    await waitFor(() =>
      expect(saveDataSource).toHaveBeenCalledWith('PurchaseOrder', 'draft-1', {
        appliesTo: 'TENANT',
        kind: 'INTERNAL',
        schema: { name: 'operationdata', type: 'shared' },
      }),
    );
  });
  it('compares live and proposed schemas for a storage draft', async () => {
    vi.mocked(getDataSource)
      .mockResolvedValueOnce({
        kind: 'INTERNAL',
        scope: 'TENANT_OVERRIDE',
        status: 'DRAFT',
        schema: { name: 'operationdata', type: 'shared' },
        availableSchemas: [
          {
            name: 'operationdata',
            label: 'Operational Data',
            category: 'operational',
          },
        ],
      })
      .mockResolvedValueOnce({
        kind: 'INTERNAL',
        scope: 'INTERNAL',
        status: 'LIVE',
        schema: { name: 'fhir', type: 'shared' },
      });
    render(
      <DataSourcePanel resourceType="PurchaseOrder" changeSetId="draft-1" />,
    );
    expect(
      await screen.findByText(
        'Live schema: fhir · Proposed schema: operationdata',
      ),
    ).toBeVisible();
    expect(
      screen.getByText(
        /does not confirm that existing production records have been migrated/,
      ),
    ).toBeVisible();
  });
  it('defaults to operational data when no current schema is returned', async () => {
    vi.mocked(getDataSource).mockResolvedValueOnce({
      kind: 'INTERNAL',
      scope: 'INTERNAL',
      status: 'DRAFT',
      availableSchemas: [
        { name: 'patientdata', label: 'Patient Data', category: 'clinical' },
        {
          name: 'operationdata',
          label: 'Operational Data',
          category: 'operational',
        },
      ],
    });
    render(
      <DataSourcePanel resourceType="PurchaseOrder" changeSetId="draft-1" />,
    );
    expect(await screen.findByLabelText('Schema')).toHaveValue('operationdata');
    fireEvent.click(screen.getByRole('button', { name: 'Save to change set' }));
    await waitFor(() =>
      expect(saveDataSource).toHaveBeenCalledWith('PurchaseOrder', 'draft-1', {
        appliesTo: 'TENANT',
        kind: 'INTERNAL',
        schema: { name: 'operationdata', type: 'shared' },
      }),
    );
  });
  it('uses server schema labels, preserves the current schema, and saves the selected value', async () => {
    vi.mocked(getDataSource).mockResolvedValueOnce({
      kind: 'INTERNAL',
      scope: 'INTERNAL',
      status: 'LIVE',
      schema: { name: 'fhir', type: 'shared' },
      availableSchemas: [
        { name: 'patientdata', label: 'Patient Data', category: 'clinical' },
        {
          name: 'operationdata',
          label: 'Operational Data',
          category: 'operational',
        },
      ],
    });
    render(
      <DataSourcePanel resourceType="PurchaseOrder" changeSetId="draft-1" />,
    );
    const schema = await screen.findByLabelText('Schema');
    expect(schema).toHaveValue('fhir');
    expect(
      screen.getByRole('option', { name: 'fhir (current)' }),
    ).toBeVisible();
    expect(screen.getByRole('option', { name: 'Patient Data' })).toHaveValue(
      'patientdata',
    );
    fireEvent.change(schema, { target: { value: 'operationdata' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save to change set' }));
    await waitFor(() =>
      expect(saveDataSource).toHaveBeenCalledWith('PurchaseOrder', 'draft-1', {
        appliesTo: 'TENANT',
        kind: 'INTERNAL',
        schema: { name: 'operationdata', type: 'shared' },
      }),
    );
  });
  it('asks for a schema when the backend does not provide a current schema', async () => {
    vi.mocked(getDataSource).mockResolvedValueOnce({
      kind: 'INTERNAL',
      scope: 'INTERNAL',
      status: 'DRAFT',
      availableSchemas: [
        { name: 'patientdata', label: 'Patient Data', category: 'clinical' },
      ],
    });
    render(
      <DataSourcePanel resourceType="Observation" changeSetId="draft-1" />,
    );
    const schema = await screen.findByLabelText('Schema');
    expect(schema).toHaveValue('');
    fireEvent.change(schema, { target: { value: 'patientdata' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save to change set' }));
    await waitFor(() =>
      expect(saveDataSource).toHaveBeenCalledWith('Observation', 'draft-1', {
        appliesTo: 'TENANT',
        kind: 'INTERNAL',
        schema: { name: 'patientdata', type: 'shared' },
      }),
    );
  });
  it('reflects the drafted schema returned after saving', async () => {
    const availableSchemas = [
      {
        name: 'operationdata',
        label: 'Operational Data',
        category: 'operational',
      },
    ];
    vi.mocked(getDataSource)
      .mockResolvedValueOnce({
        kind: 'INTERNAL',
        scope: 'INTERNAL',
        status: 'LIVE',
        schema: { name: 'fhir' },
        availableSchemas,
      })
      .mockResolvedValueOnce({
        kind: 'INTERNAL',
        scope: 'INTERNAL',
        status: 'DRAFT',
        schema: { name: 'operationdata', type: 'shared' },
        availableSchemas,
      });
    render(
      <DataSourcePanel resourceType="PurchaseOrder" changeSetId="draft-1" />,
    );
    fireEvent.change(await screen.findByLabelText('Schema'), {
      target: { value: 'operationdata' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save to change set' }));
    expect(await screen.findByText('Schema: operationdata')).toBeVisible();
    expect(screen.getByLabelText('Schema')).toHaveValue('operationdata');
  });
  it('does not guess a category or overwrite an unchanged schema', async () => {
    vi.mocked(getDataSource).mockResolvedValueOnce({
      kind: 'INTERNAL',
      scope: 'INTERNAL',
      status: 'LIVE',
      schema: { name: 'fhir', type: 'shared' },
      availableSchemas: [
        {
          name: 'operationdata',
          label: 'Operational Data',
          category: 'operational',
        },
      ],
    });
    render(
      <DataSourcePanel resourceType="PurchaseOrder" changeSetId="draft-1" />,
    );
    expect(await screen.findByLabelText('Schema')).toHaveValue('fhir');
    fireEvent.click(screen.getByRole('button', { name: 'Save to change set' }));
    await waitFor(() =>
      expect(saveDataSource).toHaveBeenCalledWith('PurchaseOrder', 'draft-1', {
        appliesTo: 'TENANT',
        kind: 'INTERNAL',
      }),
    );
  });
  it('shows no editable schema selector for read-only access', async () => {
    vi.mocked(getDataSource).mockResolvedValueOnce({
      kind: 'INTERNAL',
      scope: 'INTERNAL',
      status: 'LIVE',
      schema: { name: 'patientdata' },
      availableSchemas: [
        { name: 'patientdata', label: 'Patient Data', category: 'clinical' },
      ],
    });
    render(
      <DataSourcePanel resourceType="Patient" changeSetId="draft-1" readOnly />,
    );
    expect(await screen.findByText('Schema: patientdata')).toBeVisible();
    expect(screen.queryByLabelText('Schema')).toBeNull();
  });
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
