import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PatientRecordsRoleRoute from './PatientRecordsRoleRoute';

const currentRole = vi.hoisted(() => ({ value: 'clinician' }));
const assigned = vi.hoisted(() => ({ roles: ['clinician'], loading: false }));
vi.mock('react-redux', () => ({
  useSelector: (selector: (state: unknown) => unknown) =>
    selector({ ui: { role: currentRole.value } }),
}));
vi.mock('../hooks/useAssignedRoles', () => ({
  useAssignedRoles: () => assigned,
}));
vi.mock('./ClinicianPatientRecordsPage', () => ({
  default: () => <div>Clinician records page</div>,
}));
vi.mock('./PatientSelfRecordsPage', () => ({
  default: () => <div>Patient self-records page</div>,
}));

afterEach(() => {
  cleanup();
  currentRole.value = 'clinician';
  assigned.roles = ['clinician'];
  assigned.loading = false;
});

describe('PatientRecordsRoleRoute', () => {
  it('dispatches clinicians to the clinician records page', () => {
    currentRole.value = 'clinician';
    render(
      <MemoryRouter>
        <PatientRecordsRoleRoute />
      </MemoryRouter>,
    );
    expect(screen.getByText('Clinician records page')).toBeVisible();
    expect(screen.queryByText('Patient self-records page')).toBeNull();
  });

  it('dispatches patients to the patient self-records page', () => {
    assigned.roles = ['patient'];
    currentRole.value = 'patient';
    render(
      <MemoryRouter>
        <PatientRecordsRoleRoute />
      </MemoryRouter>,
    );
    expect(screen.getByText('Patient self-records page')).toBeVisible();
    expect(screen.queryByText('Clinician records page')).toBeNull();
  });

  it('does not let a patient selected UI role elevate a patient-only account', () => {
    assigned.roles = ['patient'];
    currentRole.value = 'clinician';
    render(
      <MemoryRouter>
        <PatientRecordsRoleRoute />
      </MemoryRouter>,
    );
    expect(screen.getByText('Patient self-records page')).toBeVisible();
    expect(screen.queryByText('Clinician records page')).toBeNull();
  });

  it('uses the clinician page for a clinician-only account even if patient UI role is stale', () => {
    assigned.roles = ['clinician'];
    currentRole.value = 'patient';
    render(
      <MemoryRouter>
        <PatientRecordsRoleRoute />
      </MemoryRouter>,
    );
    expect(screen.getByText('Clinician records page')).toBeVisible();
    expect(screen.queryByText('Patient self-records page')).toBeNull();
  });
});
