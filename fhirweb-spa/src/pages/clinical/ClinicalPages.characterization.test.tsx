import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import ConsultNoteDetailPage from './ConsultNoteDetailPage';
import ClinicalConsultPage from './ClinicalConsultPage';
import EncounterCrudPage from '../crud/EncounterCrudPage';

const api = vi.hoisted(() => ({
  encounter: {} as any,
  observations: [] as any[],
  loading: false,
  create: vi.fn(),
  update: vi.fn(),
  transition: vi.fn(),
  remove: vi.fn(),
  search: vi.fn(),
  emptyBundle: { entry: [] },
}));

vi.mock('../../services/fhir/client', () => ({
  useGetPatientQuery: () => ({
    data: {
      resourceType: 'Patient',
      id: 'patient-1',
      name: [{ text: 'Ada Patient' }],
    },
  }),
  useGetResourceByIdQuery: () => ({
    data: api.encounter,
    isLoading: api.loading,
  }),
  useSearchByEncounterQuery: (args: any, options: any) => {
    api.search(args, options);
    return {
      data: {
        entry: (args.resourceType === 'Observation'
          ? api.observations
          : []
        ).map((resource) => ({ resource })),
      },
      isLoading: api.loading,
    };
  },
  useCreateResourceMutation: () => [api.create, { isLoading: false }],
  useUpdateResourceMutation: () => [api.update, { isLoading: false }],
  useTransitionEncounterMutation: () => [api.transition, { isLoading: false }],
  useDeleteResourceMutation: () => [api.remove, { isLoading: false }],
  useGetPractitionersQuery: () => ({ data: api.emptyBundle }),
  useGetOrganizationsQuery: () => ({ data: api.emptyBundle }),
  useGetConditionsQuery: () => ({ data: api.emptyBundle }),
  useGetLocationsQuery: () => ({ data: api.emptyBundle }),
  useGetPractitionerByIdQuery: () => ({}),
}));

function mount(page: React.ReactElement, crud = false) {
  return render(
    <MemoryRouter
      initialEntries={[
        crud
          ? '/patient/patient-1/encounter/encounter-1'
          : '/patient/patient-1/consult/encounter-1',
      ]}
    >
      <Routes>
        <Route
          element={
            <Outlet
              context={{
                patient: {
                  resourceType: 'Patient',
                  id: 'patient-1',
                  name: [
                    { text: 'Ada Patient', given: ['Ada'], family: 'Patient' },
                  ],
                },
                patientId: 'patient-1',
              }}
            />
          }
        >
          <Route
            path={
              crud
                ? '/patient/:id/encounter/:resourceId'
                : '/patient/:id/consult/:encounterId'
            }
            element={page}
          />
        </Route>
        <Route path="/queue" element={<div>Queue destination</div>} />
        <Route
          path="/patient/:id/encounter"
          element={<div>Encounter destination</div>}
        />
      </Routes>
    </MemoryRouter>,
  );
}

// Shape of an RTK Query mutation trigger result on success.
const succeeded = (data: unknown) =>
  Object.assign(Promise.resolve({ data }), {
    unwrap: () => Promise.resolve(data),
  });

beforeEach(() => {
  vi.clearAllMocks();
  api.loading = false;
  api.observations = [];
  api.encounter = {
    resourceType: 'Encounter',
    id: 'encounter-1',
    status: 'in-progress',
    subject: {
      reference: 'Patient/patient-1',
      display: 'Ada Patient',
    },
    actualPeriod: { start: '2026-12-12T08:30:00+08:00' },
    location: [
      {
        location: { identifier: { value: 'in-consultation' } },
        status: 'active',
        period: { start: '2026-12-12T00:30:00Z' },
      },
    ],
  };
  api.create.mockResolvedValue({ data: { id: 'created-1' } });
  api.update.mockImplementation(() => succeeded(api.encounter));
  api.transition.mockResolvedValue({ data: api.encounter });
  api.remove.mockImplementation(() => succeeded({}));
});

describe('clinical page characterization', () => {
  it('scopes note queries to the route encounter and preserves read-only mode', () => {
    api.encounter.status = 'completed';
    mount(<ConsultNoteDetailPage />);
    expect(screen.getAllByText('Ada Patient').length).toBeGreaterThan(0);
    expect(api.search).toHaveBeenCalledWith(
      { resourceType: 'Observation', encounterId: 'encounter-1' },
      { skip: false },
    );
    expect(
      screen.queryByRole('button', { name: 'Update Vital Signs' }),
    ).not.toBeInTheDocument();
  });

  it('completes the consultation through its configured workflow action before navigating', async () => {
    mount(<ClinicalConsultPage />);
    fireEvent.click(
      screen.getAllByRole('button', { name: /Finish Consult/ })[0],
    );
    await waitFor(() => expect(api.transition).toHaveBeenCalledOnce());
    expect(api.transition).toHaveBeenCalledWith({
      id: 'encounter-1',
      actionId: 'apply-complete-consult',
      actorRole: 'Clinician',
    });
    expect(api.update).not.toHaveBeenCalled();
    expect(await screen.findByText('Queue destination')).toBeInTheDocument();
  });

  it('keeps failed completion on the consultation page', async () => {
    api.transition.mockResolvedValue({ error: {} });
    mount(<ClinicalConsultPage />);
    fireEvent.click(
      screen.getAllByRole('button', { name: /Finish Consult/ })[0],
    );
    expect(
      (await screen.findAllByText(/Failed to finish consult/)).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText('Queue destination')).not.toBeInTheDocument();
    expect(api.update).not.toHaveBeenCalled();
  });

  it('deletes the encounter identified by the route only after confirmation', async () => {
    mount(<EncounterCrudPage />, true);
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(api.remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Delete encounter' }));
    await waitFor(() =>
      expect(api.remove).toHaveBeenCalledWith({
        resourceType: 'Encounter',
        id: 'encounter-1',
      }),
    );
    expect(
      await screen.findByText('Encounter destination'),
    ).toBeInTheDocument();
  });

  it('creates the FHIR vital panel with route references and the selected datetime', async () => {
    const { container } = mount(<ClinicalConsultPage />);
    fireEvent.change(screen.getByPlaceholderText('e.g. 98'), {
      target: { value: '97' },
    });
    fireEvent.change(container.querySelector('input[type="datetime-local"]')!, {
      target: { value: '2026-12-12T09:15' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Vital Signs' }));
    await waitFor(() => expect(api.create).toHaveBeenCalledOnce());
    const resource = api.create.mock.calls[0][0].resource;
    expect(resource).toMatchObject({
      resourceType: 'Observation',
      status: 'final',
      subject: { reference: 'Patient/patient-1' },
      encounter: { reference: 'Encounter/encounter-1' },
      code: { coding: [{ code: '85353-1' }] },
      component: [
        {
          code: { coding: [{ code: '59408-5' }] },
          valueQuantity: { value: 97, code: '%' },
        },
      ],
    });
    expect(resource.effectiveDateTime).toMatch(
      /^2026-12-12T09:15:00[+-]\d{2}:\d{2}$/,
    );
  });

  it('keeps encounter overview siblings when editing nested type fields', async () => {
    api.encounter.type = [
      {
        text: 'Review',
        coding: [
          { system: 'urn:encounter-type', code: 'review', display: 'Review' },
        ],
      },
    ];
    mount(<EncounterCrudPage />, true);
    fireEvent.click(screen.getAllByRole('button', { name: 'Edit' })[0]);
    fireEvent.change(screen.getByLabelText('Encounter Type'), {
      target: { value: 'Follow-up' },
    });
    expect(screen.getByLabelText('Status')).toHaveValue('in-progress');
    expect(screen.getByLabelText('Encounter Type')).toHaveValue('Follow-up');
  });

  it('saves a note care plan with FHIR route references and closes its form', async () => {
    mount(<ConsultNoteDetailPage />);
    fireEvent.click(screen.getByRole('button', { name: /Care Plan/ }));
    fireEvent.click(screen.getByRole('button', { name: '+ Add Care Plan' }));
    fireEvent.change(
      screen.getByPlaceholderText('e.g. HFrEF Management Plan'),
      { target: { value: ' Follow-up ' } },
    );
    fireEvent.change(screen.getByPlaceholderText(/Outline management goals/), {
      target: { value: ' Repeat review ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Care Plan' }));
    await waitFor(() => expect(api.create).toHaveBeenCalledOnce());
    expect(api.create.mock.calls[0][0]).toMatchObject({
      resourceType: 'CarePlan',
      resource: {
        resourceType: 'CarePlan',
        status: 'active',
        intent: 'order',
        title: 'Follow-up',
        description: 'Repeat review',
        subject: { reference: 'Patient/patient-1' },
        encounter: { reference: 'Encounter/encounter-1' },
      },
    });
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Save Care Plan' }),
      ).not.toBeInTheDocument(),
    );
  });

  it('keeps note save errors visible and the form open', async () => {
    api.create.mockResolvedValue({ error: {} });
    mount(<ConsultNoteDetailPage />);
    fireEvent.click(screen.getByRole('button', { name: /Care Plan/ }));
    fireEvent.click(screen.getByRole('button', { name: '+ Add Care Plan' }));
    fireEvent.change(screen.getByPlaceholderText(/Outline management goals/), {
      target: { value: 'Review' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Care Plan' }));
    expect(
      await screen.findByText('Failed to save. Please retry.'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Save Care Plan' }),
    ).toBeInTheDocument();
  });

  it('preserves nested participant coding when updating its text', () => {
    api.encounter.participant = [
      {
        type: [
          {
            text: 'Attender',
            coding: [{ code: 'ATND', system: 'urn:participant' }],
          },
        ],
        period: { start: '2026-12-12T00:30:00Z', end: '2026-12-12T01:00:00Z' },
      },
    ];
    mount(<EncounterCrudPage />, true);
    fireEvent.click(screen.getAllByRole('button', { name: 'Edit' })[0]);
    fireEvent.change(screen.getByLabelText('Type Text'), {
      target: { value: 'Reviewing doctor' },
    });
    expect(screen.getByLabelText('Type Coding')).toHaveValue('ATND');
    expect(screen.getByLabelText('Period End')).toHaveValue('2026-12-12T01:00');
  });

  it('shows loading instead of editable encounter and note sections', () => {
    api.loading = true;
    const crud = mount(<EncounterCrudPage />, true);
    expect(
      screen.queryByRole('button', { name: 'Edit' }),
    ).not.toBeInTheDocument();
    expect(crud.container.querySelector('.animate-spin')).not.toBeNull();
    crud.unmount();
    const note = mount(<ConsultNoteDetailPage />);
    expect(note.container.querySelector('.animate-spin')).not.toBeNull();
    expect(
      screen.queryByRole('button', { name: /Add Finding/ }),
    ).not.toBeInTheDocument();
  });

  it('retains investigation drafts while switching steps and saves radiology as a CodeableReference', async () => {
    mount(<ClinicalConsultPage />);
    fireEvent.click(screen.getByRole('button', { name: /Lab Investigations/ }));
    fireEvent.change(
      screen.getByPlaceholderText('e.g. Full Blood Count, LFT, HbA1c...'),
      { target: { value: 'Chest X-ray' } },
    );
    fireEvent.click(screen.getByRole('button', { name: /Radiology Orders/ }));
    expect(
      screen.getByPlaceholderText('e.g. Chest X-ray, CT Abdomen, MRI Brain...'),
    ).toHaveValue('Chest X-ray');
    fireEvent.click(screen.getByRole('button', { name: /Place.*Order/ }));
    await waitFor(() => expect(api.create).toHaveBeenCalledOnce());
    expect(api.create.mock.calls[0][0]).toMatchObject({
      resourceType: 'ServiceRequest',
      resource: {
        resourceType: 'ServiceRequest',
        category: [
          { coding: [{ system: 'http://snomed.info/sct', code: '394914008' }] },
        ],
        code: { concept: { text: 'Chest X-ray' } },
        subject: { reference: 'Patient/patient-1' },
        encounter: { reference: 'Encounter/encounter-1' },
      },
    });
  });

  it('updates the route encounter with its patient subject before navigating', async () => {
    mount(<EncounterCrudPage />, true);
    fireEvent.click(screen.getAllByRole('button', { name: 'Edit' })[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    await waitFor(() => expect(api.update).toHaveBeenCalledOnce());
    expect(api.update).toHaveBeenCalledWith({
      resourceType: 'Encounter',
      id: 'encounter-1',
      resource: expect.objectContaining({
        resourceType: 'Encounter',
        subject: {
          reference: 'Patient/patient-1',
          display: 'Ada Patient',
        },
      }),
    });
    expect(
      await screen.findByText('Encounter destination'),
    ).toBeInTheDocument();
    expect(api.create).not.toHaveBeenCalled();
  });
});
