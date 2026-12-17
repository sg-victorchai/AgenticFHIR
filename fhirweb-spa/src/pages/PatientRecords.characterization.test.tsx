import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import ClinicianPatientRecordsPage from './ClinicianPatientRecordsPage';
import PatientSelfRecordsPage from './PatientSelfRecordsPage';
import { TABS } from '../components/patient-records/RecordsQuery';

const api = vi.hoisted(() => ({
  queries: vi.fn(),
  conversation: vi.fn(),
  locate: vi.fn(),
  refetch: vi.fn().mockResolvedValue({}),
  bundle: { entry: [], total: 0 },
  resources: {} as Record<string, any[]>,
  fetch: vi.fn(),
  scroll: vi.fn(),
}));

vi.mock('react-redux', () => ({
  useSelector: (select: any) =>
    select({ auth: { user: { id: 'clinician-1' } } }),
}));
vi.mock('fhirclient/browser', () => ({
  ready: vi.fn().mockRejectedValue(new Error('No SMART session')),
}));
vi.mock('../services/auth/oidc', () => ({
  getAuthenticatedHeaders: async (headers: Record<string, string>) => ({
    ...headers,
    Authorization: 'Bearer test-token',
  }),
  getOidcUser: async () => null,
  getOwnPatientFhirId: () => 'patient-1',
}));
vi.mock('../services/fhir/client', () => ({
  useGetPatientQuery: () => ({
    data: {
      resourceType: 'Patient',
      id: 'patient-1',
      name: [{ text: 'Ada Patient' }],
      identifier: [{ value: 'MRN-1' }],
    },
  }),
  useSearchByPatientQuery: (args: any, options: unknown) => {
    api.queries(args, options);
    const resources = api.resources[args.resourceType];
    const offset = Number(args.extraParams._offset);
    return {
      data: resources
        ? {
            entry: resources
              .slice(offset, offset + 5)
              .map((resource) => ({ resource })),
            total: resources.length,
          }
        : api.bundle,
      isLoading: false,
      refetch: api.refetch,
    };
  },
  useLazySearchByPatientQuery: () => [api.locate],
  useGetResourceByIdQuery: (args: any) => ({
    data: api.resources[args.resourceType]?.find(
      (resource) => resource.id === args.id,
    ),
  }),
  useGetObservationsByIdsQuery: () => ({}),
}));
vi.mock('../components/modals/AgentConversationModal', () => ({
  ASSISTANT_NAME: 'Assistant',
  default: (props: any) => {
    api.conversation(props);
    return <div>Conversation boundary</div>;
  },
}));

function LocationProbe() {
  const location = useLocation();
  return (
    <output data-testid="location">
      {location.pathname}
      {location.search}
    </output>
  );
}

function mount(clinician: boolean, search = '') {
  return render(
    <MemoryRouter initialEntries={[`/patient/patient-1/records${search}`]}>
      <LocationProbe />
      <Routes>
        <Route
          path="/patient/:id/records"
          element={
            clinician ? (
              <ClinicianPatientRecordsPage />
            ) : (
              <PatientSelfRecordsPage />
            )
          }
        />
        <Route path="/queue" element={<p>Queue destination</p>} />
        <Route path="/patient-portal" element={<p>Portal destination</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }));
  vi.stubGlobal('fetch', api.fetch);
  HTMLElement.prototype.scrollIntoView = api.scroll;
  api.resources = {};
  localStorage.clear();
  sessionStorage.clear();
  api.locate.mockReturnValue({ unwrap: async () => api.bundle });
});

describe('actual patient records workspace', () => {
  it.each([true, false])(
    'keeps neutral browsing read-only (clinician=%s)',
    async (clinician) => {
      mount(clinician);
      expect(
        await screen.findByRole('heading', { name: 'Patient Records' }),
      ).toBeInTheDocument();
      expect(screen.getByText('Ada Patient')).toBeInTheDocument();
      for (const { label } of TABS) {
        fireEvent.click(
          screen.getAllByRole('button', { name: new RegExp(label) })[0],
        );
      }
      expect(
        screen.queryByRole('button', {
          name: /^(Create|Edit|Delete|Save|Update)$/,
        }),
      ).not.toBeInTheDocument();
      expect(api.queries).toHaveBeenCalledWith(
        expect.objectContaining({
          patientId: 'patient-1',
          resourceType: 'Observation',
          customHeaders: { 'x-api-repository': 'ALL' },
          extraParams: expect.objectContaining({ _count: '5', _offset: '0' }),
        }),
        { skip: false },
      );
      expect(
        screen.getAllByRole('button', { name: /Semantic Search/ }).length,
      ).toBeGreaterThan(0);
      expect(
        screen.queryAllByRole('button', { name: /Upload & Review/ }).length,
      ).toBe(2);
    },
  );

  it('resizes the mobile upload panel by dragging without scrolling the page', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: false }));
    vi.stubGlobal('innerHeight', 1000);
    mount(true);
    await screen.findByRole('heading', { name: 'Patient Records' });
    fireEvent.click(
      screen.getAllByRole('button', { name: /Upload & Review/ })[0],
    );

    const handle = await screen.findByRole('button', {
      name: 'Resize upload panel',
    });
    const close = screen.getByTitle('Close upload panel');
    const panel = handle.closest('.fixed') as HTMLDivElement;
    expect(handle.parentElement).toBe(close.parentElement);
    expect(screen.queryByTitle('Expand upload panel')).not.toBeInTheDocument();
    expect(
      screen.queryByTitle('Collapse upload panel'),
    ).not.toBeInTheDocument();
    expect(panel.style.height).toBe('50vh');

    const originalOverflow = document.body.style.overflow;
    const originalOverscroll = document.body.style.overscrollBehavior;
    const dispatchPointerEvent = (
      type: string,
      pointerId: number,
      clientY: number,
    ) => {
      const event = new Event(type, { bubbles: true });
      Object.defineProperties(event, {
        pointerId: { value: pointerId },
        clientY: { value: clientY },
        button: { value: 0 },
      });
      fireEvent(handle, event);
    };

    dispatchPointerEvent('pointerdown', 9, 400);
    expect(document.body.style.overflow).toBe('hidden');
    expect(document.body.style.overscrollBehavior).toBe('none');
    dispatchPointerEvent('pointermove', 9, 200);
    expect(panel.style.height).toBe('70vh');
    dispatchPointerEvent('pointerup', 9, 200);
    expect(document.body.style.overflow).toBe(originalOverflow);
    expect(document.body.style.overscrollBehavior).toBe(originalOverscroll);
  });

  it.each([true, false])(
    'passes persona and patient context to conversation (clinician=%s)',
    async (clinician) => {
      mount(clinician);
      await screen.findByRole('heading', { name: 'Patient Records' });
      fireEvent.click(
        screen.getAllByRole('button', {
          name: clinician ? /AI Consult/ : /Ask AI/,
        })[0],
      );
      await screen.findByText('Conversation boundary');
      expect(api.conversation).toHaveBeenLastCalledWith(
        expect.objectContaining({
          patientId: 'patient-1',
          accessToken: 'test-token',
          agentConfig: expect.objectContaining({
            personaId: clinician ? 'clinician-digital-twin' : 'digital-twin',
            audience: clinician ? 'clinician' : 'patient',
            ...(clinician
              ? { missionContext: { delegatedBy: 'clinician-1' } }
              : {}),
          }),
        }),
      );
    },
  );

  it('consumes consultation navigation only for the clinician', async () => {
    mount(true, '?consult=1');
    await screen.findByText('Conversation boundary');
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/patient/patient-1/records',
      ),
    );
    expect(screen.getByTestId('location')).not.toHaveTextContent('consult=1');
  });

  it('resizes the mobile conversation panel by dragging without scrolling the page', async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: false }));
    vi.stubGlobal('innerHeight', 1000);
    mount(false);
    await screen.findByRole('heading', { name: 'Patient Records' });
    fireEvent.click(screen.getByRole('button', { name: /Ask AI/ }));
    const conversation = await screen.findByText('Conversation boundary');
    const panel = conversation.parentElement!;
    expect(panel.style.getPropertyValue('--agent-panel-height')).toBe('50vh');
    expect(panel).toHaveClass('h-[var(--agent-panel-height)]');

    const dragger = screen.getByRole('button', {
      name: 'Resize AI assistant panel',
    });
    expect(screen.queryByTitle('Expand panel')).not.toBeInTheDocument();
    expect(screen.queryByTitle('Collapse panel')).not.toBeInTheDocument();
    const originalOverflow = document.body.style.overflow;
    const originalOverscroll = document.body.style.overscrollBehavior;
    const dispatchPointerEvent = (
      type: string,
      pointerId: number,
      clientY: number,
    ) => {
      const event = new Event(type, { bubbles: true });
      Object.defineProperties(event, {
        pointerId: { value: pointerId },
        clientY: { value: clientY },
        button: { value: 0 },
      });
      fireEvent(dragger, event);
    };

    dispatchPointerEvent('pointerdown', 5, 400);
    expect(document.body.style.overflow).toBe('hidden');
    dispatchPointerEvent('pointermove', 5, 100);
    expect(panel.style.getPropertyValue('--agent-panel-height')).toBe('80vh');
    dispatchPointerEvent('pointermove', 5, 300);
    expect(panel.style.getPropertyValue('--agent-panel-height')).toBe('60vh');
    dispatchPointerEvent('pointerup', 5, 300);
    expect(document.body.style.overflow).toBe(originalOverflow);
    expect(document.body.style.overscrollBehavior).toBe(originalOverscroll);

    fireEvent.keyDown(dragger, { key: 'ArrowUp' });
    expect(panel.style.getPropertyValue('--agent-panel-height')).toBe('65vh');
    fireEvent.click(screen.getByTitle('Close AI panel'));
    expect(screen.queryByText('Conversation boundary')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Ask AI/ }));
    const reopened = await screen.findByText('Conversation boundary');
    expect(reopened.parentElement!).toHaveStyle({
      '--agent-panel-height': '65vh',
    });
  });

  it('does not turn patient consultation URLs into clinician actions', async () => {
    mount(false, '?consult=1');
    await screen.findByRole('heading', { name: 'Patient Records' });
    expect(api.conversation).not.toHaveBeenCalled();
    expect(
      screen.queryByRole('button', { name: /AI Consult/ }),
    ).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('link', { name: /Back to Patient Portal/ }),
    );
    expect(screen.getByText('Portal destination')).toBeInTheDocument();
  });

  it('returns clinicians to their queue', () => {
    mount(true);
    fireEvent.click(screen.getByRole('link', { name: /Back to Queue/ }));
    expect(screen.getByText('Queue destination')).toBeInTheDocument();
  });

  it('owns row expansion, pagination, sort and medication reset in the real workspace', () => {
    api.resources.Encounter = Array.from({ length: 6 }, (_, index) => ({
      resourceType: 'Encounter',
      id: `encounter-${index}`,
      status: 'completed',
      type: [{ text: `Visit ${index}` }],
    }));
    const { container } = mount(true);
    fireEvent.click(container.querySelector('#record-encounter-0')!);
    expect(screen.getAllByText('encounter-0').length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByTitle('Next page')[0]);
    expect(api.queries).toHaveBeenCalledWith(
      expect.objectContaining({
        resourceType: 'Encounter',
        extraParams: expect.objectContaining({ _offset: '5' }),
      }),
      { skip: false },
    );
    fireEvent.click(screen.getByRole('columnheader', { name: /Date/ }));
    expect(api.queries).toHaveBeenCalledWith(
      expect.objectContaining({
        resourceType: 'Encounter',
        extraParams: expect.objectContaining({
          _offset: '0',
          _sort: '_lastUpdated',
        }),
      }),
      { skip: false },
    );
    fireEvent.click(screen.getAllByRole('button', { name: /^Medication$/ })[0]);
    fireEvent.click(
      screen.getByRole('button', { name: 'Medication Dispense' }),
    );
    expect(api.queries).toHaveBeenLastCalledWith(
      expect.objectContaining({
        resourceType: 'CarePlan',
        extraParams: expect.objectContaining({
          _offset: '0',
          _sort: '-_lastUpdated',
        }),
      }),
      { skip: false },
    );
  });

  it('locates search matches on their page, resets sort, expands and scrolls the record', async () => {
    const target = {
      resourceType: 'Observation',
      id: 'target',
      status: 'final',
      code: { text: 'Target glucose' },
      valueQuantity: { value: 99, unit: 'mg/dL' },
    };
    api.resources.Observation = [
      ...Array.from({ length: 5 }, (_, index) => ({
        ...target,
        id: `other-${index}`,
      })),
      target,
    ];
    api.locate.mockReturnValue({
      unwrap: async () => ({
        entry: api.resources.Observation.map((resource) => ({ resource })),
      }),
    });
    api.fetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          query: 'glucose',
          totalResults: 1,
          results: [
            {
              resourceType: 'Observation',
              resourceId: 'target',
              score: 0.9,
              sources: ['semantic'],
              contributions: {},
            },
          ],
        }),
        { status: 200 },
      ),
    );
    const { container } = mount(true);
    fireEvent.click(
      screen.getAllByRole('button', { name: /^Observation$/ })[0],
    );
    fireEvent.click(screen.getByRole('columnheader', { name: /Date/ }));
    fireEvent.click(
      screen.getAllByRole('button', { name: /Semantic Search/ })[0],
    );
    fireEvent.change(
      screen.getByPlaceholderText(/medications for hypertension/),
      { target: { value: 'glucose' } },
    );
    fireEvent.click(screen.getByRole('button', { name: /^Search$/ }));
    fireEvent.click(
      await screen.findByRole('button', { name: /Target glucose: 99/ }),
    );
    await waitFor(() => expect(api.scroll).toHaveBeenCalled());
    expect(api.locate).toHaveBeenCalledWith(
      expect.objectContaining({
        resourceType: 'Observation',
        patientId: 'patient-1',
        customHeaders: { 'x-api-repository': 'ALL' },
        extraParams: { _sort: '-_lastUpdated', _count: '100', _offset: '0' },
      }),
    );
    expect(api.queries).toHaveBeenCalledWith(
      expect.objectContaining({
        resourceType: 'Observation',
        extraParams: expect.objectContaining({
          _offset: '5',
          _sort: '-_lastUpdated',
        }),
      }),
      { skip: false },
    );
    expect(container.querySelector('#record-target')).toHaveClass('bg-blue-50');
    expect(
      screen.queryByRole('dialog', { name: 'Search results' }),
    ).not.toBeInTheDocument();
    const [, request] = api.fetch.mock.calls[0];
    expect(JSON.parse(request.body)).toMatchObject({
      scope: 'PATIENT',
      patientId: 'patient-1',
      structuredFilters: { subject: 'Patient/patient-1' },
    });
    expect(request.headers.Authorization).toBe('Bearer test-token');
  });

  it('shows search OperationOutcome errors and dismisses and clears the results', async () => {
    api.fetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          resourceType: 'OperationOutcome',
          issue: [
            {
              severity: 'error',
              code: 'invalid',
              diagnostics: 'Search denied',
            },
          ],
        }),
        { status: 403 },
      ),
    );
    mount(false);
    await screen.findByRole('heading', { name: 'Patient Records' });
    fireEvent.click(
      screen.getAllByRole('button', { name: /Semantic Search/ })[0],
    );
    const input = screen.getByPlaceholderText(/medications for hypertension/);
    fireEvent.change(input, { target: { value: 'glucose' } });
    fireEvent.click(screen.getByRole('button', { name: /^Search$/ }));
    expect(await screen.findByText('Search denied')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(
      screen.queryByRole('dialog', { name: 'Search results' }),
    ).not.toBeInTheDocument();
    fireEvent.focus(input);
    expect(
      screen.getByRole('dialog', { name: 'Search results' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(input).toHaveValue('');
    expect(
      screen.queryByRole('dialog', { name: 'Search results' }),
    ).not.toBeInTheDocument();
  });
});
