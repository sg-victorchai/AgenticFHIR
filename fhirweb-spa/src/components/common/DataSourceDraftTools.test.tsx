import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DataSourceDraftTools from './DataSourceDraftTools';
import { removeTenantDataSource } from '../../services/dataSourceDraftService';

vi.mock('../../services/auth/oidc', () => ({
  getAuthenticatedHeaders: vi.fn(
    async (headers: Record<string, string>) => headers,
  ),
}));

const props = {
  resourceType: 'Claim/Request',
  changeSetId: 'draft-1',
  providerId: 'payer/db',
  canWriteAllTenants: true,
};
const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockResolvedValue({ ok: true, status: 204 });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe('DataSourceDraftTools', () => {
  it('drafts each operation with the sandbox header and correct payload', async () => {
    const onChanged = vi.fn();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<DataSourceDraftTools {...props} onChanged={onChanged} />);

    fireEvent.click(
      screen.getByRole('button', { name: 'Remove tenant override' }),
    );
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByLabelText('Mapping YAML'), {
      target: { value: 'resource: ClaimRequest' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save mapping draft' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(2));
    fireEvent.click(
      screen.getByRole('button', { name: 'Remove stored mapping' }),
    );
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(3));
    fireEvent.change(screen.getByLabelText('Draft DDL'), {
      target: { value: 'CREATE TABLE claim (id text);' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save DDL draft' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(4));

    expect(fetchMock).toHaveBeenCalledTimes(4);
    const calls = fetchMock.mock.calls;
    expect(calls[0][0]).toContain(
      '/api/admin/data-assets/Claim%2FRequest/data-source?appliesTo=TENANT',
    );
    expect(calls[0][1].method).toBe('DELETE');
    expect(calls[1][0]).toContain(
      '/api/admin/data-sources/payer%2Fdb/mappings/Claim%2FRequest',
    );
    expect(calls[1][1].method).toBe('PUT');
    expect(JSON.parse(calls[1][1].body)).toEqual({
      spec: 'resource: ClaimRequest',
    });
    expect(calls[2][0]).toBe(calls[1][0]);
    expect(calls[2][1].method).toBe('DELETE');
    expect(calls[3][0]).toContain(
      '/api/admin/data-assets/Claim%2FRequest/data-source/$ddl',
    );
    expect(calls[3][1].method).toBe('POST');
    expect(JSON.parse(calls[3][1].body)).toEqual({
      ddl: 'CREATE TABLE claim (id text);',
    });
    for (const [, init] of calls)
      expect(init.headers['X-Sandbox-ID']).toBe('draft-1');
  });

  it('requires a sandbox for all writes and permission and a provider for mapping writes', async () => {
    const { rerender } = render(
      <DataSourceDraftTools {...props} changeSetId="  " />,
    );
    expect(
      screen.getByRole('button', { name: 'Remove tenant override' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Remove stored mapping' }),
    ).toBeDisabled();
    expect(screen.getByLabelText('Draft DDL')).toBeDisabled();
    await expect(removeTenantDataSource('Claim', ' ')).rejects.toThrow(
      'A service change set is required.',
    );
    rerender(<DataSourceDraftTools {...props} canWriteAllTenants={false} />);
    expect(
      screen.getByRole('button', { name: 'Remove tenant override' }),
    ).toBeEnabled();
    expect(screen.getByLabelText('Mapping YAML')).toBeDisabled();
    expect(screen.getByLabelText('Draft DDL')).toBeDisabled();
    rerender(<DataSourceDraftTools {...props} providerId={undefined} />);
    expect(screen.getByLabelText('Mapping YAML')).toBeDisabled();
    expect(screen.getByLabelText('Draft DDL')).toBeEnabled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not send either delete when confirmation is declined', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<DataSourceDraftTools {...props} />);
    fireEvent.click(
      screen.getByRole('button', { name: 'Remove tenant override' }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Remove stored mapping' }),
    );
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows structured backend validation problems without notifying changes', async () => {
    const onChanged = vi.fn();
    fetchMock.mockResolvedValue({
      ok: false,
      status: 422,
      text: async () =>
        JSON.stringify({
          message: 'Invalid mapping',
          problems: [
            { path: 'fields.id', message: 'Column not found' },
            'Unknown source',
          ],
        }),
    });
    render(<DataSourceDraftTools {...props} onChanged={onChanged} />);
    fireEvent.change(screen.getByLabelText('Mapping YAML'), {
      target: { value: 'invalid' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save mapping draft' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Invalid mapping');
    expect(alert).toHaveTextContent('fields.id: Column not found');
    expect(alert).toHaveTextContent('Unknown source');
    expect(onChanged).not.toHaveBeenCalled();
  });

  it('shows FHIR OperationOutcome validation details', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 422,
      text: async () =>
        JSON.stringify({
          resourceType: 'OperationOutcome',
          issue: [
            {
              expression: ['ddl'],
              diagnostics: 'Only CREATE TABLE is allowed',
            },
            { details: { text: 'Invalid schema' } },
          ],
        }),
    });
    render(<DataSourceDraftTools {...props} />);
    fireEvent.change(screen.getByLabelText('Draft DDL'), {
      target: { value: 'DROP TABLE claim;' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save DDL draft' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('ddl: Only CREATE TABLE is allowed');
    expect(alert).toHaveTextContent('Invalid schema');
  });
});
