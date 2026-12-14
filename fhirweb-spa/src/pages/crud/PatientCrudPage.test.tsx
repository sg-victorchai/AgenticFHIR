import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PatientCrudPage from './PatientCrudPage';

const api = vi.hoisted(() => ({
  patient: {} as any,
  getPatient: vi.fn(),
  createPatient: vi.fn(),
  updatePatient: vi.fn(),
}));

vi.mock('../../services/fhir/client', () => ({
  useGetPatientQuery: (id: string, options: object) => {
    api.getPatient(id, options);
    return {
      data: id ? api.patient : undefined,
      isLoading: false,
      isError: false,
    };
  },
  useCreatePatientMutation: () => [api.createPatient, { isLoading: false }],
  useUpdatePatientMutation: () => [api.updatePatient, { isLoading: false }],
}));

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/patient/new" element={<PatientCrudPage />} />
        <Route path="/patient/:id/details" element={<PatientCrudPage />} />
        <Route
          path="/patient/:id/visit/new"
          element={<div>Visit registration destination</div>}
        />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  api.patient = {
    resourceType: 'Patient',
    id: 'patient-42',
    active: false,
    name: [{ use: 'official', family: 'Lovelace', given: ['Ada'] }],
    telecom: [],
    gender: 'female',
    address: [],
    identifier: [],
  };
  api.createPatient.mockImplementation(() => ({
    unwrap: () => Promise.resolve({ id: 'patient-created' }),
  }));
  api.updatePatient.mockImplementation(() => ({
    unwrap: () => Promise.resolve(api.patient),
  }));
});

describe('PatientCrudPage characterization', () => {
  it('creates a patient from new-route defaults and navigates after success', async () => {
    const { container } = renderAt('/patient/new');

    expect(
      screen.getByRole('heading', { name: 'New Patient' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
    expect(
      screen.getByRole('combobox', { name: 'Patient active status' }),
    ).toHaveValue('true');
    expect(
      screen.getByRole('combobox', { name: 'Patient gender' }),
    ).toHaveValue('unknown');
    expect(
      container.querySelector<HTMLInputElement>('input[name="name.0.family"]'),
    ).toHaveValue('');
    expect(
      container.querySelector<HTMLInputElement>('input[name="name.0.given"]'),
    ).toHaveValue('');
    expect(api.getPatient).toHaveBeenCalledWith('', { skip: true });

    fireEvent.change(
      container.querySelector<HTMLInputElement>('input[name="name.0.family"]')!,
      { target: { value: 'Hopper' } },
    );
    fireEvent.change(
      container.querySelector<HTMLInputElement>('input[name="name.0.given"]')!,
      { target: { value: 'Grace' } },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(api.createPatient).toHaveBeenCalledOnce());
    expect(api.createPatient).toHaveBeenCalledWith({
      resourceType: 'Patient',
      active: true,
      name: [{ use: 'official', family: 'Hopper', given: ['Grace'] }],
      telecom: [],
      gender: 'unknown',
      address: [],
      identifier: [],
    });
    expect(
      await screen.findByText('Visit registration destination'),
    ).toBeInTheDocument();
  });

  it('updates the route patient and returns to view mode after success', async () => {
    renderAt('/patient/patient-42/details');

    expect(
      await screen.findByRole('heading', { name: 'Patient: Lovelace, Ada' }),
    ).toBeInTheDocument();
    expect(api.getPatient).toHaveBeenCalledWith('patient-42', { skip: false });
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(api.updatePatient).toHaveBeenCalledOnce());
    expect(api.updatePatient).toHaveBeenCalledWith(api.patient);
    expect(
      await screen.findByRole('button', { name: 'Edit' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Save' }),
    ).not.toBeInTheDocument();
  });
});
