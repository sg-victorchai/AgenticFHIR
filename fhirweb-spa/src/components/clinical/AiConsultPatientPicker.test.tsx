import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AiConsultPatientPicker from './AiConsultPatientPicker';
import {
  createRecentPatientScope,
  rememberRecentPatient,
} from '../../utils/recentPatients';

const mocks = vi.hoisted(() => ({
  createFHIRClient: vi.fn(),
  read: vi.fn(),
  dispatch: vi.fn(),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector: (state: unknown) => unknown) =>
    selector({ auth: { user: { id: 'clinician-1' } } }),
}));

vi.mock('../../services/fhir/client', () => ({
  createFHIRClient: mocks.createFHIRClient,
  useSearchPatientsQuery: () => ({ data: { entry: [] }, isFetching: false }),
}));

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  mocks.read.mockReset();
  mocks.createFHIRClient.mockReset();
  mocks.dispatch.mockReset();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('AiConsultPatientPicker recent patients', () => {
  it('re-fetches recent patient details using stored IDs only', async () => {
    const patient = {
      resourceType: 'Patient',
      id: 'patient-1',
      name: [{ text: 'Recent Patient' }],
      identifier: [{ system: 'urn:example:national-id', value: 'external-id' }],
    };
    mocks.read.mockResolvedValue(patient);
    mocks.createFHIRClient.mockResolvedValue({ read: mocks.read });
    const scope = createRecentPatientScope('clinician-1');
    rememberRecentPatient('patient-1', scope);

    render(
      <MemoryRouter>
        <AiConsultPatientPicker isOpen onClose={vi.fn()} />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Recent Patient')).toBeVisible();
    expect(mocks.read).toHaveBeenCalledWith({
      resourceType: 'Patient',
      id: 'patient-1',
    });
    const storedIds = sessionStorage.getItem(
      'ai-consult-recent-patient-ids:clinician-1:default',
    );
    expect(storedIds).toBe('["patient-1"]');
    expect(storedIds).not.toContain('external-id');
  });

  it('starts one-third down the mobile viewport and follows vertical drags', () => {
    vi.stubGlobal('innerWidth', 390);
    vi.stubGlobal('innerHeight', 900);

    const { getByTestId } = render(
      <MemoryRouter>
        <AiConsultPatientPicker isOpen onClose={vi.fn()} />
      </MemoryRouter>,
    );

    const panel = getByTestId('ai-consult-picker-panel');
    const handle = getByTestId('ai-consult-drag-handle');
    expect(panel.className).toContain('top-[33.333dvh]');
    vi.spyOn(panel, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 300, 390, 400),
    );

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

    dispatchPointerEvent('pointerdown', 7, 400);
    dispatchPointerEvent('pointermove', 7, 300);

    expect(panel).toHaveStyle({ top: '200px' });
  });
});
