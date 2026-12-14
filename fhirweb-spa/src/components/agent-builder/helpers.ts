import type {
  AuthoringSession,
  ScenarioDetail,
} from '../../services/agentBuilderService';
import {
  newCohortGroup,
  type CohortGroupDraft,
} from './EvaluationCohortEditor';

export const qualityScoreToPercent = (score?: number): number | undefined => {
  if (score === undefined || score === null || !Number.isFinite(score))
    return undefined;
  const percent = score >= 0 && score <= 1 ? score * 100 : score;
  return Math.round(percent * 10) / 10;
};

export const sessionDisplayName = (session: AuthoringSession): string => {
  const personaName = session.persona_name?.trim();
  if (personaName) return personaName;
  const description = session.description?.trim();
  if (!description) return 'Untitled persona';
  const title = (
    description.split(/\s+(?:to|so that|in order to)\s+/i)[0] || description
  )
    .replace(/[.!?]+$/, '')
    .trim();
  return title.charAt(0).toLocaleUpperCase() + title.slice(1);
};

export const normalizeConfirmationName = (name: string) =>
  name
    .normalize('NFKC')
    .replace(/^\s*persona\s+spec\s*:\s*/i, '')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/\s*-\s*/g, '-')
    .replace(/\s+/g, ' ')
    .trim();

export const abandonmentTargetName = (session: AuthoringSession) =>
  session.persona_name?.replace(/^\s*persona\s+spec\s*:\s*/i, '').trim() ||
  session.session_id;

export const matchesAbandonmentName = (
  input: string,
  session: AuthoringSession,
) =>
  normalizeConfirmationName(input) ===
  normalizeConfirmationName(abandonmentTargetName(session));

export const editableSession = (status: string) =>
  ['IN_PROGRESS', 'AWAITING_REVIEW'].includes(status);

export const lifecycleStages = [
  'DRAFT',
  'QUALITY_GATE_PENDING',
  'QUALITY_GATE_APPROVED',
  'UAT_TRAINING',
  'MONITORING',
];
export const stageLabels = [
  'Author review',
  'Quality review',
  'Sandbox ready',
  'Sandbox evaluation',
  'Live monitoring',
];
export const nextStageText: Record<string, string> = {
  DRAFT:
    'Review and revise the draft. Author approval sends it to quality review.',
  QUALITY_GATE_PENDING:
    'Review the prompt, tools and guardrails. Quality sign-off is required before sandbox testing.',
  QUALITY_GATE_APPROVED:
    'Quality checks passed. Enter the sandbox to run evaluations.',
  UAT_TRAINING:
    'Seed an isolated tenant, evaluate and compare versions. Review a completed run before production approval.',
  PRODUCTION_APPROVED:
    'Approved for production; runtime activation is pending.',
  MONITORING:
    'Live in production. Monitor results and flag improvements when needed.',
  IMPROVEMENT_CANDIDATE:
    'Fork a new draft version to begin an improvement cycle.',
};

export const scenarioSeedGroups = (
  scenario: ScenarioDetail,
): CohortGroupDraft[] => {
  const groups = scenario.seedSpec?.cohortGroups;
  if (!Array.isArray(groups) || !groups.length) return [newCohortGroup()];
  return groups.map((group: any) => ({
    label: String(group.label || ''),
    count: Number(group.count || 1),
    patientProfile: {
      minAge: String(group.patientProfile?.minAge ?? ''),
      maxAge: String(group.patientProfile?.maxAge ?? ''),
      gender: group.patientProfile?.gender ?? '',
      city: group.patientProfile?.city ?? '',
      state: group.patientProfile?.state ?? '',
      postalCode: group.patientProfile?.postalCode ?? '',
      country: group.patientProfile?.country ?? '',
    },
    conditionCodes: Array.isArray(group.conditionCodes)
      ? group.conditionCodes.join(', ')
      : '',
    noObservations: Boolean(group.noObservations),
    observationConstraints: Array.isArray(group.observationConstraints)
      ? group.observationConstraints.map((rule: any) => ({
          loincCode: String(rule.loincCode || ''),
          daysBack: Number(rule.daysBack || 180),
          comparator: String(rule.comparator || 'le'),
          value: `${rule.value ?? 0}${rule.unit === '%' ? '%' : ''}`,
          lowValue:
            rule.lowValue == null
              ? ''
              : `${rule.lowValue}${rule.unit === '%' ? '%' : ''}`,
          highValue:
            rule.highValue == null
              ? ''
              : `${rule.highValue}${rule.unit === '%' ? '%' : ''}`,
          unit: rule.unit === '%' ? '' : String(rule.unit || ''),
        }))
      : [],
    medicationRequests: Array.isArray(group.medicationRequests)
      ? group.medicationRequests.map((medication: any) => ({
          medicationCode: String(medication.medicationCode || ''),
          status: String(medication.status || 'active'),
          daysBack: Number(medication.daysBack || 180),
        }))
      : [],
  }));
};
export const dateTime = (value?: string) =>
  value ? new Date(value).toLocaleString() : '\u2014';
