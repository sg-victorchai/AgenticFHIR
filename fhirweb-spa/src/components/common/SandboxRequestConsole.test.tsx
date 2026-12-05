import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SandboxRequestConsole from './SandboxRequestConsole';
import { getSandboxRun } from '../../services/serviceChangeSetService';
import { sendSandboxRequest } from '../../services/sandboxRequestService';

vi.mock('../../services/auth/oidc', () => ({
  getAuthenticatedHeaders: vi.fn(async (headers) => ({
    ...headers,
    Authorization: 'Bearer test-token',
  })),
}));
vi.mock('../../services/serviceChangeSetService', () => ({
  getSandboxRun: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('sandbox request console', () => {
  it('rejects unsafe paths and empty sandbox IDs without fetching', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('VITE_AGENT_API_BASE_URL', 'https://api.example.test/base');
    for (const path of [
      'https://evil.test/fhir/r5/Patient',
      '//evil.test/fhir/r5/Patient',
      '/api/admin',
      'api/admin',
      '/fhir/../api/admin',
      '/fhir/..;x/api',
      '/fhir/%2e%2e/api',
      '/fhir/r5/%252e%252e/Patient',
      '/fhir/r5%2f..%2fapi',
      '/fhir\\r5/Patient',
      '/fhir//evil',
    ]) {
      await expect(
        sendSandboxRequest('draft', 'GET', path, ''),
      ).rejects.toThrow();
    }
    await expect(
      sendSandboxRequest('  ', 'GET', 'r5/Patient', ''),
    ).rejects.toThrow('service change set');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects executable markup in valid JSON request bodies before fetching', async () => {
    vi.stubEnv('VITE_AGENT_API_BASE_URL', 'https://api.example.test/base');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(<SandboxRequestConsole changeSetId="draft-1" canEdit />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Method' }), {
      target: { value: 'POST' },
    });
    fireEvent.change(screen.getByLabelText('Request body (JSON)'), {
      target: {
        value: JSON.stringify({
          resourceType: 'Patient',
          text: '<script>alert(1)</script>',
        }),
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'XSS-like executable markup is not allowed',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends authenticated sandbox headers and opens the run even for an OperationOutcome error', async () => {
    vi.stubEnv('VITE_AGENT_API_BASE_URL', 'https://api.example.test/base');
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          resourceType: 'OperationOutcome',
          issue: [{ diagnostics: 'Invalid patient' }],
        }),
        { status: 422, headers: { 'X-Sandbox-Run-Id': 'run-1' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    vi.mocked(getSandboxRun).mockResolvedValue({
      steps: [{ outcome: 'REJECTED' }],
      captures: [{ channel: 'rest-hook', outcome: 'CAPTURED' }],
    });
    render(<SandboxRequestConsole changeSetId="draft-1" canEdit />);
    fireEvent.change(screen.getByLabelText('Method'), {
      target: { value: 'POST' },
    });
    fireEvent.change(screen.getByLabelText('FHIR path'), {
      target: { value: 'r5/Patient?name=Alice' },
    });
    fireEvent.change(screen.getByLabelText('Request body (JSON)'), {
      target: { value: '{"resourceType":"Patient"}' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() =>
      expect(getSandboxRun).toHaveBeenCalledWith('draft-1', 'run-1'),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.test/base/fhir/r5/Patient?name=Alice',
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        redirect: 'error',
        headers: expect.objectContaining({
          'X-Sandbox-ID': 'draft-1',
          'X-Sandbox-Via': 'PORTAL',
          Authorization: 'Bearer test-token',
          'Content-Type': 'application/fhir+json',
        }),
      }),
    );
    expect(screen.getByText(/Response: 422/)).toBeInTheDocument();
    expect(screen.getByText(/Invalid patient/)).toBeInTheDocument();
    expect(await screen.findByText('Captured actions')).toBeInTheDocument();
    expect(
      within(
        screen.getByRole('region', { name: 'Captured actions' }),
      ).getByText(/rest-hook/),
    ).toBeInTheDocument();
  });

  it('disables sending without permission or a sandbox', () => {
    const { rerender } = render(
      <SandboxRequestConsole changeSetId="draft" canEdit={false} />,
    );
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    rerender(<SandboxRequestConsole changeSetId="" canEdit />);
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
  });
});
