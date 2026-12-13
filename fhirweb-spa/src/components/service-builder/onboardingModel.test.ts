import { describe, expect, it } from 'vitest';
import {
  completionChanges,
  contextForSkill,
  conversationMessages,
  greetingForVariant,
  stageStatusLabel,
  tokenBadges,
} from './onboardingModel';

describe('onboarding transcript and progress', () => {
  it('filters internal tool payloads and non-chat roles, joining only text blocks', () => {
    expect(
      conversationMessages({
        sessionId: 's',
        status: 'ACTIVE',
        conversation: [
          { role: 'USER', content: 'Visible' },
          {
            role: 'assistant',
            content: [
              { type: 'text', text: 'One' },
              { type: 'image', text: 'Hidden' },
              { type: 'text', text: 'Two' },
            ] as unknown as string,
          },
          { role: 'assistant', content: '[call_internal]' },
          { role: 'tool', content: 'Hidden' },
          { role: 'assistant', message: 'Fallback' },
        ],
      }),
    ).toEqual([
      { role: 'user', content: 'Visible' },
      { role: 'assistant', content: 'One\nTwo' },
      { role: 'assistant', content: 'Fallback' },
    ]);
  });
  it('preserves context inference, phase labels and completion precedence', () => {
    expect(contextForSkill('fhir4java-map-entity-storage')).toBe('storage');
    expect(contextForSkill('fhir4java-author-business-rule')).toBe('rule');
    expect(contextForSkill('fhir4java-define-entity-apis')).toBe('reconcile');
    expect(contextForSkill()).toBe('new');
    expect(greetingForVariant('reconcile', 'Claim', 4)).toContain(
      'update Workflow',
    );
    expect(stageStatusLabel('STALE')).toBe('Stale');
    expect(tokenBadges('Up to date; reconcile complete', 'reconcile')).toEqual([
      '✓ Already up to date',
    ]);
    expect(completionChanges('Heading\n- **One**\n+ `Two`')).toEqual([
      'One',
      'Two',
    ]);
  });
});
