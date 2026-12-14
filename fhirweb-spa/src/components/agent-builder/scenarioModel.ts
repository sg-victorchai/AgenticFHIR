import type {
  agentBuilderService,
  PersonaDetail,
  PersonaSummary,
  ScenarioDetail,
} from '../../services/agentBuilderService';
import { buildCohortGroups } from './EvaluationCohortEditor';
import {
  buildScenarioScoring,
  expectedWriteTypesFromBundle,
} from './ScenarioScoringEditor';
import { scenarioSeedGroups } from './helpers';
import type { ScenarioDraft } from './useScenarioDraft';

export function buildScenarioRequest(
  target: PersonaSummary,
  detail: PersonaDetail,
  draft: ScenarioDraft,
): Parameters<typeof agentBuilderService.createScenario>[0] {
  const cohortGroups = buildCohortGroups(draft.seedGroups);
  const parameters = detail.params ?? [];
  const parameterDriven = parameters.length > 0;
  const missionParams = parameterDriven
    ? Object.fromEntries(
        parameters
          .filter(
            (param) =>
              (!param.dependsOn ||
                draft.testSettings[param.dependsOn.param] ===
                  param.dependsOn.value) &&
              draft.testSettings[param.id] !== undefined &&
              draft.testSettings[param.id] !== '',
          )
          .map((param) => [param.id, draft.testSettings[param.id]]),
      )
    : target.personaType !== 'AGENT'
      ? JSON.parse(draft.scenarioParams)
      : undefined;
  const goldSets = draft.hitlGoldSets.trim()
    ? JSON.parse(draft.hitlGoldSets)
    : undefined;
  if (draft.hitlComparisonEnabled && !draft.hitlRefineInstruction.trim())
    throw new Error('Add the instruction used for the REFINE comparison run.');
  return {
    personaId: target.personaId,
    scenarioName: draft.scenarioName.trim(),
    scenarioType: target.personaType,
    seedSpec: {
      description: draft.seedDescription.trim(),
      cohortGroups,
      expectedCohortSize: cohortGroups.reduce(
        (sum, group) => sum + Number(group.count || 0),
        0,
      ),
    },
    ...(target.personaType === 'AGENT' && !parameterDriven
      ? {
          conversationScript: [
            { role: 'user', content: draft.scenarioQuestion.trim() },
          ],
        }
      : { missionParams }),
    ...(target.personaType === 'AGENT'
      ? buildScenarioScoring(draft.scenarioScoring)
      : { generateRubric: true }),
    ...(draft.hitlComparisonEnabled
      ? {
          hitlSimConfig: {
            strategy: 'APPROVE',
            refineInstruction: draft.hitlRefineInstruction.trim(),
            applyToCount: draft.hitlApplyToCount,
          },
          ...(goldSets ? { hitlStrategyGoldSets: goldSets } : {}),
        }
      : {}),
  };
}

export function revisedScenarioDraft(
  scenario: ScenarioDetail,
): Partial<ScenarioDraft> {
  const seedSpec = scenario.seedSpec || {};
  const responseCriteria = Array.isArray(scenario.responseCriteria)
    ? scenario.responseCriteria
    : typeof scenario.responseCriteria === 'string'
      ? JSON.parse(scenario.responseCriteria)
      : [];
  return {
    scenarioName: `${scenario.scenarioName} (revised)`,
    seedDescription: String(seedSpec.description || ''),
    seedGroups: scenarioSeedGroups(scenario),
    scenarioQuestion:
      scenario.conversationScript?.find((turn) => turn.role === 'user')
        ?.content || '',
    scenarioParams: JSON.stringify(scenario.missionParams || {}, null, 2),
    scenarioScoring: {
      generateRubric: scenario.generateRubric ?? !responseCriteria.length,
      criteria: responseCriteria.map(String).join('\n'),
      expectedWriteTypes: expectedWriteTypesFromBundle(scenario.expectedWrites),
      queries: (scenario.expectedQueryPatterns || []).map((pattern) => ({
        resourceType: pattern.resourceType,
        filters: Object.entries(pattern.expectedParams || {}).map(
          ([name, value]) => ({ name, value: String(value) }),
        ),
      })),
    },
    hitlComparisonEnabled: Boolean(scenario.hitlSimConfig),
    hitlRefineInstruction: scenario.hitlSimConfig?.refineInstruction || '',
    hitlApplyToCount: scenario.hitlSimConfig?.applyToCount || 10,
    hitlGoldSets: scenario.hitlStrategyGoldSets
      ? JSON.stringify(scenario.hitlStrategyGoldSets, null, 2)
      : '',
  };
}
