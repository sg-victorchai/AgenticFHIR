import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import HarmonizerWorkflow from './HarmonizerWorkflow';

const service = vi.hoisted(() => ({
  getPendingMissions: vi.fn(),
  getReview: vi.fn(),
  approve: vi.fn(),
  reject: vi.fn(),
  addRecord: vi.fn(),
  updateRecord: vi.fn(),
  resolveDuplicate: vi.fn(),
  setRecordDisposition: vi.fn(),
}));

vi.mock('../../services/harmonizerReviewService', () => ({
  createHarmonizerReviewService: () => service,
}));
vi.mock('../common/AgentResponseFormatter', () => ({
  ResourceSummaryContent: () => <div>Resource summary</div>,
}));
vi.mock('../common/FhirResourceEditor', () => ({
  FhirResourceEditor: () => <div>Resource editor</div>,
  friendlyFieldLabel: (field: string) => field,
}));

const buildMissionRequestConfig = vi.fn(async () => ({
  headers: { Authorization: 'Bearer owner-token' },
  channel: 'patient-portal' as const,
}));
const record = {
  recordId: 'record-1',
  resourceType: 'Observation',
  resource: {
    resourceType: 'Observation',
    status: 'final',
    code: { text: 'Blood pressure' },
  },
};

const openMission = async () => {
  fireEvent.click(screen.getByRole('tab', { name: 'Pending reviews' }));
  fireEvent.click(
    await screen.findByRole('button', { name: /Document import/ }),
  );
  await screen.findByRole('button', { name: /Blood pressure/ });
};

describe('HarmonizerWorkflow', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
  beforeEach(() => {
    vi.clearAllMocks();
    service.getPendingMissions.mockResolvedValue([{ missionId: 'mission-1' }]);
    service.getReview.mockResolvedValue({
      data: { records: [record] },
      etag: '"revision-2"',
    });
    service.approve.mockResolvedValue({});
    service.reject.mockResolvedValue({});
    service.updateRecord.mockResolvedValue({});
    service.addRecord.mockResolvedValue({});
    service.resolveDuplicate.mockResolvedValue({});
    service.setRecordDisposition.mockResolvedValue({});
  });

  it('allows an authorized patient owner to review without a clinician role', async () => {
    render(
      <HarmonizerWorkflow
        patientId="patient-owner"
        canUploadReview
        buildMissionRequestConfig={buildMissionRequestConfig}
        onRecordsChanged={vi.fn()}
      />,
    );
    await openMission();
    expect(service.getPendingMissions).toHaveBeenCalledWith('patient-owner');
    fireEvent.click(screen.getByRole('button', { name: 'Approve & resume' }));
    await waitFor(() =>
      expect(service.approve).toHaveBeenCalledWith(
        'mission-1',
        'Generated FHIR resources reviewed and approved.',
        '"revision-2"',
      ),
    );
  });

  it('does not expose or invoke the workflow when upload/review is unauthorized', () => {
    render(
      <HarmonizerWorkflow
        patientId="patient-owner"
        canUploadReview={false}
        buildMissionRequestConfig={buildMissionRequestConfig}
        onRecordsChanged={vi.fn()}
      />,
    );
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(service.getPendingMissions).not.toHaveBeenCalled();
    expect(buildMissionRequestConfig).not.toHaveBeenCalled();
  });

  it('uses the loaded mission ETag when saving an expanded resource', async () => {
    render(
      <HarmonizerWorkflow
        patientId="owner"
        canUploadReview
        buildMissionRequestConfig={buildMissionRequestConfig}
        onRecordsChanged={vi.fn()}
      />,
    );
    await openMission();
    fireEvent.click(screen.getByRole('button', { name: /Blood pressure/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit resource' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save resource' }));
    await waitFor(() =>
      expect(service.updateRecord).toHaveBeenCalledWith(
        'mission-1',
        'record-1',
        record.resource,
        '"revision-2"',
      ),
    );
  });

  it('binds additions to the expanded mission and its ETag', async () => {
    render(
      <HarmonizerWorkflow
        patientId="owner"
        canUploadReview
        buildMissionRequestConfig={buildMissionRequestConfig}
        onRecordsChanged={vi.fn()}
      />,
    );
    await openMission();
    fireEvent.click(
      screen.getByRole('button', { name: 'Add missing resource' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save resource' }));
    await waitFor(() =>
      expect(service.addRecord).toHaveBeenCalledWith(
        'mission-1',
        { resourceType: 'Observation', status: 'final' },
        '"revision-2"',
      ),
    );
  });

  it('fetches fresh ETags for duplicate and disposition decisions', async () => {
    render(
      <HarmonizerWorkflow
        patientId="owner"
        canUploadReview
        buildMissionRequestConfig={buildMissionRequestConfig}
        onRecordsChanged={vi.fn()}
      />,
    );
    await openMission();
    service.getReview.mockResolvedValue({
      data: { records: [record] },
      etag: '"revision-3"',
    });
    fireEvent.click(screen.getByRole('button', { name: /Blood pressure/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Mark as duplicate' }));
    await waitFor(() =>
      expect(service.resolveDuplicate).toHaveBeenCalledWith(
        'mission-1',
        'record-1',
        'SKIP',
        '"revision-3"',
      ),
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole('button', { name: /Blood pressure/ }));
    expect(
      screen.getByRole('button', { name: 'Mark as ignored' }),
    ).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Ignore reason' }), {
      target: { value: 'Not clinically relevant' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Mark as ignored' }));
    await waitFor(() =>
      expect(service.setRecordDisposition).toHaveBeenCalledWith(
        'mission-1',
        'record-1',
        'IGNORE',
        'Not clinically relevant',
        '"revision-3"',
      ),
    );
  });

  it.each(['REVISE', 'DISCARD'] as const)(
    'preserves the expanded %s decision payload and fresh ETag',
    async (mode) => {
      render(
        <HarmonizerWorkflow
          patientId="owner"
          canUploadReview
          buildMissionRequestConfig={buildMissionRequestConfig}
          onRecordsChanged={vi.fn()}
        />,
      );
      await openMission();
      fireEvent.click(
        screen.getByRole('button', {
          name: mode === 'REVISE' ? 'Request changes' : 'Discard',
        }),
      );
      await waitFor(() =>
        expect(service.reject).toHaveBeenCalledWith(
          'mission-1',
          mode,
          '',
          '"revision-2"',
        ),
      );
    },
  );

  it('does not approve after permission is revoked while fetching the ETag', async () => {
    const props = {
      patientId: 'owner',
      canUploadReview: true,
      buildMissionRequestConfig,
      onRecordsChanged: vi.fn(),
    };
    const { rerender } = render(<HarmonizerWorkflow {...props} />);
    await openMission();
    let resolveReview!: (value: unknown) => void;
    service.getReview.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveReview = resolve;
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Approve & resume' }));
    rerender(<HarmonizerWorkflow {...props} canUploadReview={false} />);
    await act(async () =>
      resolveReview({ data: { records: [record] }, etag: '"late"' }),
    );
    expect(service.approve).not.toHaveBeenCalled();
    expect(props.onRecordsChanged).not.toHaveBeenCalled();
  });

  it('resets the workflow and ignores stale pending missions when the patient changes', async () => {
    let resolveMissions!: (value: unknown) => void;
    service.getPendingMissions.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveMissions = resolve;
      }),
    );
    const props = {
      canUploadReview: true,
      buildMissionRequestConfig,
      onRecordsChanged: vi.fn(),
    };
    const { rerender } = render(
      <HarmonizerWorkflow {...props} patientId="first" />,
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Pending reviews' }));
    rerender(<HarmonizerWorkflow {...props} patientId="second" />);
    await act(async () => resolveMissions([{ missionId: 'stale-mission' }]));
    expect(screen.queryByText('stale-mission')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Pending reviews' }));
    await screen.findByText('mission-1');
    expect(service.getPendingMissions).toHaveBeenLastCalledWith('second');
  });

  it('aborts in-flight status polling on close and ignores late completion', async () => {
    let resolveStatus!: (response: Response) => void;
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ jobId: 'job-1:run', status: 'QUEUED' })),
      )
      .mockReturnValueOnce(
        new Promise<Response>((resolve) => {
          resolveStatus = resolve;
        }),
      );
    vi.stubGlobal('fetch', fetchMock);
    const onRecordsChanged = vi.fn();
    const { container, unmount } = render(
      <HarmonizerWorkflow
        patientId="owner"
        canUploadReview
        buildMissionRequestConfig={buildMissionRequestConfig}
        onRecordsChanged={onRecordsChanged}
      />,
    );
    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: {
        files: [new File(['notes'], 'notes.pdf', { type: 'application/pdf' })],
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Upload & Review' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
      inputs: {
        patientId: 'owner',
        documentContent: 'bm90ZXM=',
        documentType: 'pdf',
        metadata: { source: 'PORTAL_UPLOAD' },
      },
      execution: { mode: 'async', timeout: '600s', maxTokens: 100000 },
    });
    const signal = fetchMock.mock.calls[1][1].signal as AbortSignal;
    unmount();
    expect(signal.aborted).toBe(true);
    vi.useFakeTimers();
    await act(async () =>
      resolveStatus(new Response(JSON.stringify({ status: 'COMPLETED' }))),
    );
    await act(async () => vi.advanceTimersByTimeAsync(10000));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(onRecordsChanged).not.toHaveBeenCalled();
  });

  it('notifies records once after successful completion without resetting the delay on rerender', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ jobId: 'job-1:run', status: 'QUEUED' })),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: 'COMPLETED' })),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ status: 'COMPLETED', outputs: { created: 1 } }),
        ),
      );
    vi.stubGlobal('fetch', fetchMock);
    const onRecordsChanged = vi.fn();
    const props = {
      patientId: 'owner',
      canUploadReview: true,
      buildMissionRequestConfig,
      onRecordsChanged,
    };
    const { container, rerender } = render(<HarmonizerWorkflow {...props} />);
    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: {
        files: [new File(['notes'], 'notes.pdf', { type: 'application/pdf' })],
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Upload & Review' }));
    await screen.findByText('Summary');
    expect(onRecordsChanged).not.toHaveBeenCalled();
    rerender(<HarmonizerWorkflow {...props} />);
    await waitFor(() => expect(onRecordsChanged).toHaveBeenCalledOnce(), {
      timeout: 2500,
    });
    expect(fetchMock.mock.calls[1][0]).toContain('$status?job=job-1');
    expect(fetchMock.mock.calls[0][1].headers).toEqual({
      Authorization: 'Bearer owner-token',
    });
  });

  it('clears the polling delay timer when the workflow closes', async () => {
    let resolveStatus!: (response: Response) => void;
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ jobId: 'job-1', status: 'QUEUED' })),
      )
      .mockReturnValueOnce(
        new Promise<Response>((resolve) => {
          resolveStatus = resolve;
        }),
      );
    vi.stubGlobal('fetch', fetchMock);
    const { container, unmount } = render(
      <HarmonizerWorkflow
        patientId="owner"
        canUploadReview
        buildMissionRequestConfig={buildMissionRequestConfig}
        onRecordsChanged={vi.fn()}
      />,
    );
    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: {
        files: [new File(['notes'], 'notes.pdf', { type: 'application/pdf' })],
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Upload & Review' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    vi.useFakeTimers();
    await act(async () =>
      resolveStatus(new Response(JSON.stringify({ status: 'RUNNING' }))),
    );
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    await act(async () => vi.advanceTimersByTimeAsync(10000));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each(['REVISE', 'DISCARD'] as const)(
    'preserves the full-review %s payload',
    async (mode) => {
      vi.stubGlobal(
        'fetch',
        vi
          .fn()
          .mockResolvedValueOnce(
            new Response(JSON.stringify({ jobId: 'job-1', status: 'QUEUED' })),
          )
          .mockResolvedValueOnce(
            new Response(JSON.stringify({ status: 'AWAITING_REVIEW' })),
          ),
      );
      const { container } = render(
        <HarmonizerWorkflow
          patientId="owner"
          canUploadReview
          buildMissionRequestConfig={buildMissionRequestConfig}
          onRecordsChanged={vi.fn()}
        />,
      );
      fireEvent.change(container.querySelector('input[type="file"]')!, {
        target: {
          files: [
            new File(['notes'], 'notes.pdf', { type: 'application/pdf' }),
          ],
        },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Upload & Review' }));
      await screen.findByRole('button', { name: /Blood pressure/ });
      fireEvent.click(
        screen.getByRole('button', {
          name: mode === 'REVISE' ? 'Request changes' : 'Discard',
        }),
      );
      if (mode === 'REVISE') {
        expect(
          screen.getByRole('button', { name: 'Submit changes' }),
        ).toBeDisabled();
        fireEvent.change(screen.getByRole('textbox'), {
          target: { value: '  Correct the observation  ' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Submit changes' }));
      }
      await waitFor(() =>
        expect(service.reject).toHaveBeenCalledWith(
          'job-1',
          mode,
          mode === 'REVISE'
            ? 'Correct the observation'
            : 'Discard this document import.',
          '"revision-2"',
        ),
      );
    },
  );
});
