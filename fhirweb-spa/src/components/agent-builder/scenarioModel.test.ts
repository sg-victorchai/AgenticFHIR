import { expect, it } from 'vitest';
import type {
  PersonaDetail,
  ScenarioDetail,
} from '../../services/agentBuilderService';
import { newCohortGroup } from './EvaluationCohortEditor';
import { newScenarioScoring } from './ScenarioScoringEditor';
import { buildScenarioRequest, revisedScenarioDraft } from './scenarioModel';
import type { ScenarioDraft } from './useScenarioDraft';

const persona: PersonaDetail = {
  personaId: 'persona-1',
  version: 'v1',
  name: 'Test',
  personaType: 'AGENT',
  lifecycleState: 'UAT_TRAINING',
  authoringSource: 'portal',
  params: [
    { id: 'enabled' },
    { id: 'count', dependsOn: { param: 'enabled', value: true } },
    { id: 'hidden', dependsOn: { param: 'enabled', value: false } },
    { id: 'empty' },
  ],
};
const draft: ScenarioDraft = {
  scenarioName: '  Parameter scenario  ',
  scenarioQuestion: 'Unused question',
  scenarioScoring: newScenarioScoring(),
  testSettings: { enabled: true, count: 0, hidden: 'omit', empty: '' },
  scenarioParams: '{}',
  seedDescription: ' Synthetic patients ',
  seedGroups: [{ ...newCohortGroup(), label: 'Cohort', count: 2 }],
  hitlComparisonEnabled: false,
  hitlRefineInstruction: '',
  hitlApplyToCount: 10,
  hitlGoldSets: '',
};
it('preserves zero-valued dependent parameters and excludes hidden and empty values', () => {
  const request = buildScenarioRequest(persona, persona, draft);
  expect(request.missionParams).toEqual({ enabled: true, count: 0 });
  expect(request.conversationScript).toBeUndefined();
  expect(request.scenarioName).toBe('Parameter scenario');
  expect(request.seedSpec.expectedCohortSize).toBe(2);
  expect(request.hitlSimConfig).toBeUndefined();
});
it('keeps pipeline JSON payloads separate from agent conversation scripts', () => {
  const pipeline = { ...persona, personaType: 'DATA_PIPELINE', params: [] };
  const request = buildScenarioRequest(pipeline, pipeline, {
    ...draft,
    scenarioParams: '{"documentType":"text"}',
  });
  expect(request.missionParams).toEqual({ documentType: 'text' });
  expect(request.generateRubric).toBe(true);
  expect(request.conversationScript).toBeUndefined();
});
it('restores saved revision scoring and HITL fields without mutating its blueprint', () => {
  const scenario: ScenarioDetail = {
    scenarioId: 'saved-1',
    scenarioName: 'Saved',
    scenarioType: 'AGENT',
    responseCriteria: '["Care gaps"]',
    generateRubric: false,
    seedSpec: {
      cohortGroups: [
        { label: 'Cohort', count: 1, patientProfile: { minAge: 0 } },
      ],
    },
    hitlSimConfig: {
      strategy: 'APPROVE',
      refineInstruction: 'Follow-up',
      applyToCount: 3,
    },
  };
  const revised = revisedScenarioDraft(scenario);
  expect(revised.scenarioName).toBe('Saved (revised)');
  expect(revised.scenarioScoring?.criteria).toBe('Care gaps');
  expect(revised.seedGroups?.[0].patientProfile.minAge).toBe('0');
  expect(revised.hitlComparisonEnabled).toBe(true);
  expect(revised.hitlApplyToCount).toBe(3);
  expect(scenario.scenarioName).toBe('Saved');
});
