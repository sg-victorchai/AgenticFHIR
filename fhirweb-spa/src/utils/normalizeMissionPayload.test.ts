import { describe, expect, it } from 'vitest';
import { normalizeMissionPayload } from './normalizeMissionPayload';

describe('normalizeMissionPayload', () => {
  it('merges nested results with top-level output precedence', () => {
    const result = normalizeMissionPayload({
      id: 'mission-1',
      status: 'completed',
      result: JSON.stringify({
        summary: 'Nested summary',
        confidence: 0.6,
        outputs: { response: 'Nested response', custom: 'nested' },
      }),
      outputs: { response: 'Top-level response', custom: 'top-level' },
    });

    expect(result).toMatchObject({
      missionId: 'mission-1',
      status: 'COMPLETED',
      goal: '',
      outputs: {
        response: 'Top-level response',
        custom: 'top-level',
        confidence: 0.6,
      },
    });
  });

  it('uses response headers when the payload has no mission id', () => {
    const headers = new Headers({
      location: 'https://api.example.test/api/mission/mission-from-location',
      'x-execution-id': 'execution-1',
    });

    expect(
      normalizeMissionPayload({ status: 'running' }, headers),
    ).toMatchObject({
      missionId: expect.any(String),
      status: 'RUNNING',
    });
    expect(
      normalizeMissionPayload({ id: 'payload-id' }, headers).missionId,
    ).toBe('payload-id');
  });

  it('keeps status defaults when result text is not structured JSON', () => {
    expect(
      normalizeMissionPayload({ result: 'plain response', success: false }),
    ).toMatchObject({
      status: 'PENDING',
      outputs: { response: undefined },
    });
  });

  it('exposes mission failure metadata and fallback failure reason', () => {
    expect(
      normalizeMissionPayload({
        result: JSON.stringify({ success: false }),
      }).failureReason,
    ).toBe('Mission execution failed');
  });
});
