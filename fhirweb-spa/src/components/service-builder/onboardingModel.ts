import type { OnboardingSessionSummary } from '../../services/configuredAssetsService';

export type ChatMessage = {
  role: 'assistant' | 'user' | 'system';
  content: string;
};
export const sessionTitleStorageKey = (sessionId: string) =>
  `service-onboarding-title:${sessionId}`;
export const phases = [
  'Model',
  'APIs',
  'Data Sources',
  'Logic',
  'Events',
  'Test Data',
  'Test',
  'Review & Promote',
];
export const stageStatusLabel = (status?: string) => {
  if (!status) return 'Unavailable';
  return (
    {
      DONE: 'Complete',
      IN_PROGRESS: 'In progress',
      NOT_STARTED: 'Not started',
      SKIPPED: 'Skipped',
      STALE: 'Stale',
    }[status] || status.replace(/_/g, ' ').toLowerCase()
  );
};
export const storageSkill = 'fhir4java-map-entity-storage';
export const ruleSkill = 'fhir4java-author-business-rule';
export const defaultSkill = 'fhir4java-model-resource-entity';
export const reconcileSkillPhases: Record<string, number> = {
  'fhir4java-model-resource-entity': 1,
  'fhir4java-define-entity-apis': 2,
  'fhir4java-model-business-workflow': 4,
  [storageSkill]: 3,
};
export const reconcilePhases = [
  { skill: 'fhir4java-model-resource-entity', label: 'Model' },
  { skill: 'fhir4java-define-entity-apis', label: 'APIs' },
  { skill: storageSkill, label: 'Data Sources' },
  { skill: 'fhir4java-model-business-workflow', label: 'Logic' },
];
export const contextForSkill = (entrySkill?: string | null) =>
  entrySkill === storageSkill
    ? 'storage'
    : entrySkill === ruleSkill
      ? 'rule'
      : entrySkill && entrySkill !== defaultSkill
        ? 'reconcile'
        : 'new';

export const greetingForVariant = (
  context: string,
  entityName: string,
  phase?: number,
) => {
  const entity = entityName || 'this asset';
  if (context === 'storage')
    return `Hi! Let's configure storage for ${entity}. Where should this data live?\n\nA1 · Internal JSON (default, no setup)\nA2 · Internal relational (platform-owned)\nB1 · External relational (existing DB)\nB2 · External REST API`;
  if (context === 'rule')
    return `What should a rule do for ${entity}? Describe the behavior in plain English and I'll help author it.`;
  if (context === 'reconcile') {
    const label =
      phase === 4
        ? 'Workflow'
        : reconcilePhases[(phase || 1) - 1]?.label || 'Model';
    return `I found the existing ${entity} asset. This session will update ${label}. What would you like to change?`;
  }
  return 'Hi! What is the new entity called, and what does it represent?';
};

export const tokenBadges = (text: string, context: string) => {
  const lower = text.toLowerCase();
  const badges: string[] = [];
  if (context === 'storage') {
    if (lower.includes('drafted')) badges.push('✓ Data source change drafted');
  } else if (context === 'rule') {
    if (/rule\s+['“].*saved|rule saved ✓/i.test(text))
      badges.push('✓ Rule saved in the service change set');
    if (lower.includes('fhirpath-guard'))
      badges.push('⚙ Generating FHIRPath expression…');
    if (lower.includes('spel-guard'))
      badges.push('⚙ Generating SpEL expression…');
    if (lower.includes('cross-resource-check'))
      badges.push('⚙ Generating FHIR search check…');
    if (
      lower.includes('fhirpath-enrichment') ||
      lower.includes('spel-enrichment')
    )
      badges.push('⚙ Generating enrichment…');
  } else if (context === 'reconcile') {
    if (lower.includes('proposed change') || lower.includes('proposed update'))
      badges.push('⚙ Reviewing changes…');
    if (lower.includes('drift detected'))
      badges.push('⚠ Drift detected — reviewing');
    if (lower.includes('no changes needed') || lower.includes('up to date'))
      badges.push('✓ Already up to date');
    else if (lower.includes('reconcile') && lower.includes('complete'))
      badges.push('✓ Updates applied');
  }
  return [...new Set(badges)];
};
export const completionChanges = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /^[•*+-]\s+/.test(line))
    .map((line) => line.replace(/^[•*+-]\s+/, '').replace(/[`*]/g, ''));
export const toolProgressText = (value: unknown) =>
  typeof value === 'string' ? value : JSON.stringify(value, null, 2);
export const isInternalToolMessage = (content: string) =>
  /(?:\[\s*\{\s*"id"\s*:\s*"(?:call|tooluse)_[^"]+"\s*,\s*"name"\s*:|\{\s*"id"\s*:\s*"(?:call|tooluse)_[^"]+"\s*,\s*"name"\s*:|\[(?:call|tooluse)_[\w-]+\])/i.test(
    content,
  );

export const conversationMessages = (
  session: OnboardingSessionSummary,
): ChatMessage[] =>
  (session.conversation || []).flatMap((message) => {
    const rawContent: unknown = message.content || message.message;
    const content =
      typeof rawContent === 'string'
        ? rawContent
        : Array.isArray(rawContent)
          ? rawContent
              .flatMap((block: unknown) => {
                if (
                  block &&
                  typeof block === 'object' &&
                  'type' in block &&
                  block.type === 'text' &&
                  'text' in block &&
                  typeof block.text === 'string'
                )
                  return [block.text];
                return [];
              })
              .join('\n')
          : '';
    const role = message.role?.toLowerCase();
    if (
      !content ||
      (role !== 'user' && role !== 'assistant') ||
      isInternalToolMessage(content)
    )
      return [];
    return [
      {
        role:
          message.role?.toLowerCase() === 'user'
            ? ('user' as const)
            : ('assistant' as const),
        content,
      },
    ];
  });
