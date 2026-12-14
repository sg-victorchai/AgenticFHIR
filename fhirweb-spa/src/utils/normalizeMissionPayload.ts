import type { MissionExecutionResult } from '../types/agent';
import { extractMissionId } from './agentResponseParser';

const parseJsonSafely = (text: string): any => {
  if (!text || !text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
};

export const normalizeMissionPayload = (
  payload: any,
  headers?: Headers,
): MissionExecutionResult => {
  const asObject = payload && typeof payload === 'object' ? payload : {};

  let parsedResult: any = null;
  if (typeof asObject.result === 'string' && asObject.result.trim()) {
    parsedResult = parseJsonSafely(asObject.result);
  } else if (asObject.result && typeof asObject.result === 'object') {
    parsedResult = asObject.result;
  }

  const summaryText =
    (typeof parsedResult?.summary === 'string' && parsedResult.summary) ||
    (typeof parsedResult?.parameters?.summary === 'string' &&
      parsedResult.parameters.summary) ||
    (typeof asObject.summary === 'string' && asObject.summary) ||
    (typeof asObject.message === 'string' && asObject.message) ||
    undefined;

  const resultOutputs =
    parsedResult?.outputs && typeof parsedResult.outputs === 'object'
      ? parsedResult.outputs
      : {};
  const payloadOutputs =
    asObject.outputs && typeof asObject.outputs === 'object'
      ? asObject.outputs
      : {};

  const outputs: MissionExecutionResult['outputs'] = {
    ...(resultOutputs as Record<string, any>),
    ...(payloadOutputs as Record<string, any>),
    response:
      (payloadOutputs as any).response ||
      (resultOutputs as any).response ||
      summaryText,
    confidence:
      typeof (payloadOutputs as any).confidence === 'number'
        ? (payloadOutputs as any).confidence
        : typeof (resultOutputs as any).confidence === 'number'
          ? (resultOutputs as any).confidence
          : typeof parsedResult?.confidence === 'number'
            ? parsedResult.confidence
            : typeof asObject.confidence === 'number'
              ? asObject.confidence
              : undefined,
    sources: (payloadOutputs as any).sources || (resultOutputs as any).sources,
    disclaimer:
      (payloadOutputs as any).disclaimer || (resultOutputs as any).disclaimer,
    executionTimeMs:
      (payloadOutputs as any).executionTimeMs ||
      (resultOutputs as any).executionTimeMs ||
      parsedResult?.durationMs ||
      asObject.durationMs,
    tokensUsed:
      (payloadOutputs as any).tokensUsed || (resultOutputs as any).tokensUsed,
    costBreakdown:
      (payloadOutputs as any).costBreakdown ||
      (resultOutputs as any).costBreakdown,
    groundingEvidence:
      (payloadOutputs as any).groundingEvidence ||
      (resultOutputs as any).groundingEvidence ||
      parsedResult?.groundingEvidence ||
      parsedResult?.parameters?.groundingEvidence ||
      asObject.groundingEvidence,
    reasoningTrace:
      (payloadOutputs as any).reasoningTrace ||
      (resultOutputs as any).reasoningTrace ||
      parsedResult?.reasoningTrace ||
      parsedResult?.parameters?.reasoningTrace ||
      asObject.reasoningTrace,
  };

  const missionIdFromHeader = headers
    ? extractMissionId({
        text: '',
        headers: {
          location: headers.get('location') || '',
          'x-mission-id': headers.get('x-mission-id') || '',
          'x-execution-id': headers.get('x-execution-id') || '',
        },
        metadata: asObject,
      })
    : null;

  const missionId =
    asObject.missionId ||
    asObject.id ||
    asObject.executionId ||
    missionIdFromHeader ||
    '';

  const status = String(
    asObject.status || parsedResult?.status || 'PENDING',
  ).toUpperCase() as MissionExecutionResult['status'];
  const failureReason =
    asObject.failureReason ||
    parsedResult?.failureReason ||
    asObject.error ||
    (parsedResult?.success === false ? 'Mission execution failed' : undefined);

  return {
    missionId,
    status,
    goal: asObject.goal || '',
    outputs,
    failureReason,
    startedAt: asObject.startedAt || asObject.createdAt,
    completedAt: asObject.completedAt,
    auditTrail: asObject.auditTrail,
  };
};
