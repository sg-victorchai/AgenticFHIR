import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PatientSelfRecordsPage from './PatientSelfRecordsPage';
import { getOidcUser, getOwnPatientFhirId } from '../services/auth/oidc';

vi.mock('../services/auth/oidc', () => ({
  getOidcUser: vi.fn(),
  getOwnPatientFhirId: vi.fn(),
}));
vi.mock('./PatientRecordsPage', () => ({
  default: ({
    config,
  }: {
    config: {
      agent: { audience: string; personaId: string };
      canConsult: boolean;
      canUploadReview: boolean;
    };
  }) => (
    <p>
      {config.agent.audience} records workspace {config.agent.personaId}{' '}
      consult:{String(config.canConsult)} review:
      {String(config.canUploadReview)}
    </p>
  ),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  sessionStorage.removeItem('smartPatientId');
});

const renderRoute = (patientId: string) =>
  render(
    <MemoryRouter initialEntries={[`/patient/${patientId}/records`]}>
      <Routes>
        <Route
          path="/patient/:id/records"
          element={<PatientSelfRecordsPage />}
        />
      </Routes>
    </MemoryRouter>,
  );

describe('PatientSelfRecordsPage', () => {
  it('renders only after authenticated patient identity matches the route', async () => {
    vi.mocked(getOidcUser).mockResolvedValue({} as never);
    vi.mocked(getOwnPatientFhirId).mockReturnValue('patient-1');
    renderRoute('patient-1');
    expect(
      await screen.findByText(/patient records workspace/),
    ).toHaveTextContent('digital-twin consult:false review:true');
  });

  it('denies a route for a different patient', async () => {
    vi.mocked(getOidcUser).mockResolvedValue({} as never);
    vi.mocked(getOwnPatientFhirId).mockReturnValue('patient-1');
    renderRoute('patient-2');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'own patient record',
    );
    expect(screen.queryByText(/patient records workspace/)).toBeNull();
  });

  it('uses the SMART launch patient ID when OIDC fhirUser is absent', async () => {
    vi.mocked(getOidcUser).mockResolvedValue({} as never);
    vi.mocked(getOwnPatientFhirId).mockReturnValue(null);
    sessionStorage.setItem('smartPatientId', 'smart-patient-1');
    renderRoute('smart-patient-1');
    await waitFor(() =>
      expect(screen.getByText(/patient records workspace/)).toBeVisible(),
    );
  });
});
