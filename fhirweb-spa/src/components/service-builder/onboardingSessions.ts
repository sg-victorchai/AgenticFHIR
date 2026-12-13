import {
  createOnboardingSession,
  getOnboardingSession,
} from '../../services/configuredAssetsService';
import {
  contextForSkill,
  conversationMessages,
  defaultSkill,
  greetingForVariant,
  reconcileSkillPhases,
  ruleSkill,
  sessionTitleStorageKey,
  storageSkill,
} from './onboardingModel';

export type OnboardingLaunch = {
  entrySkill?: string;
  context?: 'new' | 'storage' | 'rule' | 'reconcile';
  phase?: number;
  entityName?: string;
  setupTitle?: string;
};

export async function startOnboardingSession(launch?: OnboardingLaunch) {
  const entrySkill = launch?.entrySkill || defaultSkill;
  const created = await createOnboardingSession({
    ...(launch?.entityName ? { entityName: launch.entityName } : {}),
    ...(launch?.setupTitle ? { title: launch.setupTitle } : {}),
    entrySkill,
  });
  sessionStorage.setItem('service-onboarding-session', created.sessionId);
  if (launch?.setupTitle)
    sessionStorage.setItem(
      sessionTitleStorageKey(created.sessionId),
      launch.setupTitle,
    );
  const variant =
    launch?.context ||
    (entrySkill === storageSkill
      ? 'storage'
      : entrySkill === ruleSkill
        ? 'rule'
        : launch?.phase
          ? 'reconcile'
          : 'new');
  sessionStorage.setItem(
    `service-onboarding-context:${created.sessionId}`,
    variant,
  );
  return {
    session: {
      sessionId: created.sessionId,
      status: created.status,
      entityName: launch?.entityName,
      entrySkill: created.entrySkill || entrySkill,
      serviceChangeSetId: created.serviceChangeSetId,
    },
    phase: variant === 'storage' ? 3 : launch?.phase || 1,
    greeting: greetingForVariant(
      variant,
      launch?.entityName || '',
      launch?.phase,
    ),
  };
}

export async function resumeOnboardingSession(id: string) {
  const session = await getOnboardingSession(id);
  sessionStorage.setItem('service-onboarding-session', id);
  const context =
    sessionStorage.getItem(`service-onboarding-context:${id}`) ||
    contextForSkill(session.entrySkill);
  sessionStorage.setItem(`service-onboarding-context:${id}`, context);
  const history = conversationMessages(session);
  return {
    session,
    messages: history.length
      ? history
      : [
          {
            role: 'assistant' as const,
            content: greetingForVariant(
              context,
              session.entityName || '',
              reconcileSkillPhases[session.entrySkill || ''],
            ),
          },
        ],
  };
}
