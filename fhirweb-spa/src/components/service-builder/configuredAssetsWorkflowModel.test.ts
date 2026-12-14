import { describe, expect, it } from 'vitest';
import type { WorkflowStage } from '../../services/configuredAssetsService';
import {
  conditionalRoutes,
  isTerminalStage,
  orderWorkflowStages,
  transitionAction,
  transitionTargets,
  workflowConditionalRoutes,
  workflowPrerequisites,
  workflowPrimaryPath,
  workflowTerminalRoutes,
  workflowTransitionCount,
} from './configuredAssetsWorkflowModel';

describe('configured assets workflow model', () => {
  it('orders roots and branches by transition depth, then appends terminal stages in input order', () => {
    const stages: WorkflowStage[] = [
      { stageId: 'explicit-terminal', uiHint: { terminal: true } },
      {
        stageId: 'cycle-a',
        action: [
          { actionId: 'a-to-b', actionType: 'transition', toStage: 'cycle-b' },
        ],
      },
      { stageId: 'isolated-root', action: [{ actionId: 'root-action' }] },
      {
        stageId: 'start',
        action: [
          {
            actionId: 'start-branch',
            actionType: 'transition',
            toStage: 'branch',
            conditionalToStage: [{ toStage: 'side-branch' }],
          },
        ],
      },
      { stageId: 'implicit-terminal' },
      { stageId: 'side-branch', action: [{ actionId: 'side-action' }] },
      {
        stageId: 'cycle-b',
        action: [
          { actionId: 'b-to-a', actionType: 'transition', toStage: 'cycle-a' },
        ],
      },
      {
        stageId: 'branch',
        action: [{ actionId: 'finish', toStage: 'explicit-terminal' }],
      },
    ];

    expect(orderWorkflowStages(stages).map((stage) => stage.stageId)).toEqual([
      'isolated-root',
      'start',
      'side-branch',
      'branch',
      'cycle-a',
      'cycle-b',
      'explicit-terminal',
      'implicit-terminal',
    ]);
    expect(isTerminalStage(stages[0])).toBe(true);
    expect(isTerminalStage(stages[4])).toBe(true);
  });

  it('derives the primary path with direct targets before conditional branches and reports alternate terminal routes', () => {
    const stages: WorkflowStage[] = [
      {
        stageId: 'start',
        action: [
          {
            actionId: 'choose',
            actionType: 'transition',
            toStage: 'main',
            conditionalToStage: [
              { conditionQuery: 'urgent', toStage: 'urgent-end' },
            ],
          },
        ],
      },
      {
        stageId: 'main',
        action: [
          { actionId: 'complete', actionType: 'transition', toStage: 'done' },
        ],
      },
      { stageId: 'urgent-end', uiHint: { terminal: true } },
      { stageId: 'done', uiHint: { terminal: true } },
    ];
    const primaryPath = workflowPrimaryPath(orderWorkflowStages(stages));

    expect(primaryPath).toEqual(['start', 'main', 'done']);
    expect(workflowTerminalRoutes(stages, primaryPath)).toEqual([
      'start → urgent-end',
    ]);
    expect(workflowConditionalRoutes(stages)).toEqual([
      { from: 'start', condition: 'urgent', to: 'urgent-end' },
    ]);
    expect(workflowTransitionCount(stages)).toBe(3);
  });

  it('normalizes malformed optional prerequisites and conditional routes without throwing', () => {
    expect(workflowPrerequisites(null)).toEqual([]);
    expect(
      workflowPrerequisites(['valid', null, 2, { label: 'Check' }]),
    ).toEqual([{ label: 'Check' }]);
    expect(
      conditionalRoutes([
        null,
        2,
        { condition: 'legacy condition', stage: 'legacy-target' },
        {
          conditionQuery: 'preferred',
          condition: 'ignored',
          toStage: 'target',
          fhirMutation: [],
        },
        { toStage: 2 },
      ]),
    ).toEqual([
      {
        conditionQuery: 'legacy condition',
        toStage: 'legacy-target',
        fhirMutation: undefined,
      },
      { conditionQuery: 'preferred', toStage: 'target', fhirMutation: [] },
    ]);
  });

  it('recognizes transition actions case-insensitively and retains target ordering', () => {
    const action = {
      actionId: 'go',
      actionType: 'TRANSITION',
      toStage: 'direct',
      conditionalToStage: [{ toStage: 'conditional' }],
    };

    expect(transitionAction(action)).toBe(true);
    expect(transitionAction({ actionId: 'other', actionType: 'notify' })).toBe(
      false,
    );
    expect(transitionTargets(action)).toEqual(['conditional', 'direct']);
  });
});
