import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHarmonizerReviewService } from './harmonizerReviewService';

vi.mock('./auth/oidc', () => ({
  getAuthenticatedHeaders: vi.fn(async (headers = {}) => ({
    ...headers,
    Authorization: 'Bearer test',
  })),
}));

afterEach(() => vi.unstubAllGlobals());

describe('harmonizer patient review', () => {
  it('preserves the backend submitter and ETag for a patient owner', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ submittedBy: 'app-user-id', records: [] }),
          { headers: { ETag: '"v1"' } },
        ),
      )
      .mockResolvedValueOnce(new Response('{}'));
    vi.stubGlobal('fetch', fetchMock);
    const service = createHarmonizerReviewService('http://localhost:8080');
    const review = await service.getReview('job-1');
    expect(review.data.submittedBy).toBe('app-user-id');
    await service.approve('job-1', 'Approved', review.etag);
    expect(fetchMock.mock.calls[1][1].headers).toMatchObject({
      Authorization: 'Bearer test',
      'If-Match': '"v1"',
    });
  });

  it('propagates a backend denial for a non-owner', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message: 'Forbidden' }), {
          status: 403,
        }),
      ),
    );
    await expect(
      createHarmonizerReviewService('http://localhost:8080').getReview(
        'other-job',
      ),
    ).rejects.toThrow('Forbidden');
  });

  it('retains submitter UUIDs and filters pending reviews by the current patient', async () => {
    const submittedBy = '8f4ed600-8c73-4cd7-9209-2df597d79f17';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ submittedBy, records: [] }), {
          headers: { ETag: '"owner-revision"' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ missions: [{ missionId: 'owner-job' }] }),
        ),
      );
    vi.stubGlobal('fetch', fetchMock);
    const service = createHarmonizerReviewService('http://localhost:8080');
    expect((await service.getReview('owner-job')).data.submittedBy).toBe(
      submittedBy,
    );
    await service.getPendingMissions('patient/owner');
    const url = new URL(fetchMock.mock.calls[1][0]);
    expect(url.searchParams.get('submittedBy')).toBe('me');
    expect(url.searchParams.get('patient')).toBe('patient/owner');
    expect(url.searchParams.get('status')).toBe('awaiting_review');
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe(
      'Bearer test',
    );
  });
});
