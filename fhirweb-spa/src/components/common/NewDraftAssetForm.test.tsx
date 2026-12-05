import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import NewDraftAssetForm from './NewDraftAssetForm';
import {
  createDraftAsset,
  DraftAssetInput,
} from '../../services/draftAssetService';

vi.mock('../../services/auth/oidc', () => ({
  getAuthenticatedHeaders: vi.fn(async (headers) => ({
    ...headers,
    Authorization: 'Bearer test-token',
  })),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const input: DraftAssetInput = {
  resourceType: 'ClaimRequest',
  enabled: true,
  fhirVersions: ['R5'],
  interactions: {
    read: true,
    create: true,
    update: true,
    search: true,
    delete: false,
    history: false,
  },
};

describe('draft asset service', () => {
  it('posts the documented body with sandbox, tenant, and authentication headers', async () => {
    vi.stubEnv('VITE_AGENT_API_BASE_URL', 'https://api.example.test/base/');
    vi.stubEnv('VITE_TENANT_ID', 'hospital');
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response('{}', { status: 201 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    await createDraftAsset('set-1', input);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.test/base/api/admin/data-assets',
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        redirect: 'error',
        body: JSON.stringify(input),
        headers: {
          'X-Sandbox-ID': 'set-1',
          'X-Tenant-ID': 'hospital',
          Authorization: 'Bearer test-token',
          'Content-Type': 'application/json',
        },
      }),
    );
  });

  it('rejects empty sandbox IDs before fetching', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(createDraftAsset('  ', input)).rejects.toThrow(
      'onboarding set',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('preserves structured failures and status', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              detail: 'Invalid asset',
              problems: [
                { path: 'resourceType', message: 'Already configured' },
              ],
            }),
            { status: 422 },
          ),
      ),
    );
    await expect(createDraftAsset('set-1', input)).rejects.toMatchObject({
      message: 'Invalid asset',
      status: 422,
      problems: [{ path: 'resourceType', message: 'Already configured' }],
    });
  });
});

describe('new draft asset form', () => {
  it('creates a draft with selected options and calls onCreated', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response('{}', { status: 201 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const onCreated = vi.fn();
    render(
      <NewDraftAssetForm
        changeSetId="set-1"
        onCreated={onCreated}
        onCancel={vi.fn()}
      />,
    );
    expect(
      screen.getByText(
        /custom resource type also requires a StructureDefinition/,
      ),
    ).toHaveTextContent('admin review');
    fireEvent.change(screen.getByLabelText('Resource type'), {
      target: { value: ' ClaimRequest ' },
    });
    fireEvent.click(screen.getByLabelText('Enabled'));
    fireEvent.click(screen.getByLabelText('R4B'));
    fireEvent.click(screen.getByLabelText('delete'));
    fireEvent.click(screen.getByRole('button', { name: 'Create draft' }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('ClaimRequest'));
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      ...input,
      enabled: false,
      fhirVersions: ['R5', 'R4B'],
      interactions: { ...input.interactions, delete: true },
    });
  });

  it('blocks invalid names, no versions, and missing change set without fetching', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { rerender } = render(
      <NewDraftAssetForm
        changeSetId="set-1"
        onCreated={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Create draft' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Resource type must start',
    );
    fireEvent.change(screen.getByLabelText('Resource type'), {
      target: { value: 'Invalid-name' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create draft' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Resource type must start',
    );
    fireEvent.change(screen.getByLabelText('Resource type'), {
      target: { value: 'ClaimRequest' },
    });
    fireEvent.click(screen.getByLabelText('R5'));
    fireEvent.click(screen.getByRole('button', { name: 'Create draft' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Select at least one FHIR version',
    );
    rerender(
      <NewDraftAssetForm
        changeSetId=" "
        onCreated={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: 'Create draft' })).toBeDisabled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [
      409,
      {
        message:
          'ClaimRequest is being drafted in service change set set-2 (Claims)',
      },
      'being drafted in service change set set-2',
    ],
    [
      422,
      {
        detail: 'Invalid asset',
        problems: [
          { path: 'resourceType', message: 'Defined by the platform' },
        ],
      },
      'resourceType: Defined by the platform',
    ],
    [500, {}, 'Request failed (500)'],
  ])(
    'shows API error details for status %s',
    async (status, payload, expected) => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response(JSON.stringify(payload), { status })),
      );
      const onCreated = vi.fn();
      render(
        <NewDraftAssetForm
          changeSetId="set-1"
          onCreated={onCreated}
          onCancel={vi.fn()}
        />,
      );
      fireEvent.change(screen.getByLabelText('Resource type'), {
        target: { value: 'ClaimRequest' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Create draft' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(expected);
      expect(onCreated).not.toHaveBeenCalled();
    },
  );

  it('calls onCancel', () => {
    const onCancel = vi.fn();
    render(
      <NewDraftAssetForm
        changeSetId="set-1"
        onCreated={vi.fn()}
        onCancel={onCancel}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledOnce();
  });
});
