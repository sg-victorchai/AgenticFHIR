import { describe, expect, it } from 'vitest';
import { retained, validation, withoutServerVersion } from './workflowModel';

describe('workflow model contracts', () => {
  it('normalizes only server metadata and empty stage expressions without mutating input', () => {
    const workflow = {
      meta: { versionId: '2', lastUpdated: 'today', tag: ['keep'] },
      stage: [{ stageId: 'a', stageExpression: '' }],
      extension: ['keep'],
    };
    expect(withoutServerVersion(workflow)).toEqual({
      meta: { tag: ['keep'] },
      stage: [{ stageId: 'a' }],
      extension: ['keep'],
    });
    expect(workflow.stage[0].stageExpression).toBe('');
    expect(workflow.meta.versionId).toBe('2');
  });

  it('requires deletions and array order to survive readback but permits server-added fields', () => {
    expect(
      retained(
        { removed: 1 },
        { stage: ['a', 'b'] },
        { stage: ['a', 'b'], generated: true },
      ),
    ).toBe(true);
    expect(retained({ removed: 1 }, {}, { removed: 1 })).toBe(false);
    expect(retained({}, { stage: ['a', 'b'] }, { stage: ['b', 'a'] })).toBe(
      false,
    );
  });

  it('rejects invalid approval and transition destinations and duplicate IDs', () => {
    expect(
      validation({
        stage: [
          {
            stageId: 'a',
            stageType: 'approval',
            approvalConfig: { toStage: 'a', rejectStage: 'missing' },
            action: [
              { actionId: 'go', actionType: 'transition', toStage: 'missing' },
            ],
          },
          { stageId: 'a', action: [{ actionId: 'go' }] },
        ],
      }),
    ).toEqual(
      expect.arrayContaining([
        'Stage IDs must be unique.',
        'Action IDs must be unique.',
        'The approval approval destination must leave the approval stage.',
        'The approval rejection destination must be an existing stage.',
        'An approval stage needs an assigned user or approval group.',
        'Transition go needs an existing target stage.',
      ]),
    );
  });
});
