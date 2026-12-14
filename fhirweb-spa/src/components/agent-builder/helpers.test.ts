import { expect, it } from 'vitest';
import {
  abandonmentTargetName,
  editableSession,
  matchesAbandonmentName,
  qualityScoreToPercent,
  scenarioSeedGroups,
  sessionDisplayName,
} from './helpers';
import type { AuthoringSession } from '../../services/agentBuilderService';

const session: AuthoringSession = {
  session_id: 'session-1',
  authoring_mode: 'FROM_SCRATCH',
  persona_type: 'AGENT',
  status: 'IN_PROGRESS',
  current_phase: 0,
  created_at: '',
  updated_at: '',
  persona_name: 'Persona Spec: Care - Coach',
};
it('normalizes abandonment confirmation without changing the displayed session title', () => {
  expect(abandonmentTargetName(session)).toBe('Care - Coach');
  expect(matchesAbandonmentName('  Care\u2013Coach  ', session)).toBe(true);
  expect(matchesAbandonmentName('Other coach', session)).toBe(false);
  expect(sessionDisplayName(session)).toBe('Persona Spec: Care - Coach');
  expect(editableSession('AWAITING_REVIEW')).toBe(true);
  expect(editableSession('QUALITY_REVIEW')).toBe(false);
});
it('preserves percentage seed criteria and rejects non-finite scores', () => {
  expect(qualityScoreToPercent(Number.NaN)).toBeUndefined();
  expect(qualityScoreToPercent(Number.POSITIVE_INFINITY)).toBeUndefined();
  const groups = scenarioSeedGroups({
    scenarioId: 'scenario-1',
    scenarioName: 'Percent',
    scenarioType: 'AGENT',
    seedSpec: {
      cohortGroups: [
        {
          patientProfile: { minAge: 0 },
          observationConstraints: [
            { value: 7, lowValue: 5, highValue: 9, unit: '%' },
          ],
        },
      ],
    },
  });
  expect(groups[0].patientProfile.minAge).toBe('0');
  expect(groups[0].observationConstraints[0]).toEqual(
    expect.objectContaining({
      value: '7%',
      lowValue: '5%',
      highValue: '9%',
      unit: '',
    }),
  );
});
