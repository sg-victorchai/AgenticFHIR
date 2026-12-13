import type {
  WorkflowAction,
  WorkflowConditionalRoute,
  WorkflowMutation,
  WorkflowPrerequisite,
  WorkflowStage,
} from '../../services/configuredAssetsService';

export const workflowPrerequisites = (
  value: unknown,
): WorkflowPrerequisite[] => {
  const entries = Array.isArray(value) ? value : value ? [value] : [];
  return entries.filter(
    (entry): entry is WorkflowPrerequisite =>
      Boolean(entry) && typeof entry === 'object',
  );
};

export const conditionalRoutes = (
  value: unknown,
): WorkflowConditionalRoute[] => {
  const entries = Array.isArray(value) ? value : value ? [value] : [];
  return entries.flatMap((entry) => {
    if (!entry || typeof entry !== 'object') return [];
    const route = entry as Record<string, unknown>;
    const stage = route.toStage ?? route.stage;
    if (typeof stage !== 'string') return [];
    return [
      {
        ...(typeof route.conditionQuery === 'string'
          ? { conditionQuery: route.conditionQuery }
          : typeof route.condition === 'string'
            ? { conditionQuery: route.condition }
            : {}),
        toStage: stage,
        fhirMutation: Array.isArray(route.fhirMutation)
          ? (route.fhirMutation as WorkflowMutation[])
          : undefined,
      },
    ];
  });
};

export const transitionAction = (action: WorkflowAction) =>
  action.actionType?.toLowerCase() === 'transition';

export const transitionTargets = (action: WorkflowAction) => [
  ...conditionalRoutes(action.conditionalToStage).map((route) => route.toStage),
  ...(action.toStage ? [action.toStage] : []),
];

export const isTerminalStage = (stage: WorkflowStage) =>
  stage.uiHint?.terminal === true || !(stage.action?.length ?? 0);

export const orderWorkflowStages = (
  stages: WorkflowStage[],
): WorkflowStage[] => {
  const byId = new Map(stages.map((stage) => [stage.stageId, stage]));
  const incoming = new Set(
    stages.flatMap((stage) =>
      (stage.action ?? []).filter(transitionAction).flatMap(transitionTargets),
    ),
  );
  const ordered: WorkflowStage[] = [];
  const visited = new Set<string>();
  const visit = (stageId: string) => {
    if (visited.has(stageId)) return;
    visited.add(stageId);
    const stage = byId.get(stageId);
    if (!stage) return;
    if (isTerminalStage(stage)) return;
    ordered.push(stage);
    (stage.action ?? [])
      .filter(transitionAction)
      .flatMap(transitionTargets)
      .forEach(visit);
  };

  stages
    .filter((stage) => !incoming.has(stage.stageId) && !isTerminalStage(stage))
    .forEach((stage) => visit(stage.stageId));
  stages
    .filter((stage) => !isTerminalStage(stage) && !visited.has(stage.stageId))
    .forEach((stage) => visit(stage.stageId));
  return [...ordered, ...stages.filter((stage) => isTerminalStage(stage))];
};

export const workflowPrimaryPath = (stages: WorkflowStage[]): string[] => {
  const byId = new Map(stages.map((stage) => [stage.stageId, stage]));
  const incoming = new Set(
    stages.flatMap((stage) =>
      (stage.action ?? []).filter(transitionAction).flatMap(transitionTargets),
    ),
  );
  const start = stages.find(
    (stage) => !incoming.has(stage.stageId) && !isTerminalStage(stage),
  );
  if (!start) return [];

  const path: string[] = [];
  const visited = new Set<string>();
  let current: WorkflowStage | undefined = start;
  while (current && !visited.has(current.stageId)) {
    visited.add(current.stageId);
    path.push(current.stageId);
    const destinations = (current.action ?? [])
      .filter(transitionAction)
      .flatMap((action) => [
        ...(action.toStage ? [action.toStage] : []),
        ...conditionalRoutes(action.conditionalToStage).map(
          (route) => route.toStage,
        ),
      ]);
    const nextActive = destinations.find((id) => {
      const candidate = byId.get(id);
      return candidate && !isTerminalStage(candidate);
    });
    if (nextActive) {
      current = byId.get(nextActive);
      continue;
    }
    const terminal = destinations.find((id) => {
      const candidate = byId.get(id);
      return candidate && isTerminalStage(candidate);
    });
    if (terminal) path.push(terminal);
    break;
  }
  return path;
};

export const workflowTerminalRoutes = (
  stages: WorkflowStage[],
  primaryPath: string[],
) =>
  stages.flatMap((stage) =>
    (stage.action ?? [])
      .filter(transitionAction)
      .flatMap((action) => transitionTargets(action))
      .filter((target) => {
        const targetStage = stages.find(
          (candidate) => candidate.stageId === target,
        );
        return (
          targetStage &&
          isTerminalStage(targetStage) &&
          !primaryPath.includes(target)
        );
      })
      .map((target) => `${stage.stageId} → ${target}`),
  );

export const workflowConditionalRoutes = (stages: WorkflowStage[]) =>
  stages.flatMap((stage) =>
    (stage.action ?? []).filter(transitionAction).flatMap((action) =>
      conditionalRoutes(action.conditionalToStage).map((route) => ({
        from: stage.stageId,
        condition: route.conditionQuery,
        to: route.toStage,
      })),
    ),
  );

export const workflowTransitionCount = (stages: WorkflowStage[]) =>
  stages.reduce((count, stage) => {
    const actions = (stage.action ?? []).filter(transitionAction);
    return (
      count +
      actions.reduce(
        (total, action) =>
          total +
          (action.toStage ? 1 : 0) +
          conditionalRoutes(action.conditionalToStage).length,
        0,
      )
    );
  }, 0);
