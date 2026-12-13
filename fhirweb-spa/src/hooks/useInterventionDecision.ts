import { useCallback, useState } from 'react';
import { extractOperationOutcomeText } from '../utils/fhirError';
import { fetchWithTimeout } from '../utils/fetchWithTimeout';

export interface InterventionDecisionContext {
  id: string;
  missionId: string;
}

interface InterventionDecisionSuccess {
  decision: string;
  notes: string;
  missionId: string;
}

interface UseInterventionDecisionOptions {
  intervention: InterventionDecisionContext | null;
  notes: string;
  buildUrl: (interventionId: string) => string;
  buildHeaders: () => Promise<HeadersInit>;
  onSuccess: (result: InterventionDecisionSuccess) => void;
}

const DECISIONS_REQUIRING_NOTES = new Set([
  'request-changes',
  'clarify',
  'modify',
]);

const parseJsonSafely = (text: string): Record<string, unknown> => {
  if (!text || !text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
};

export const useInterventionDecision = ({
  intervention,
  notes,
  buildUrl,
  buildHeaders,
  onSuccess,
}: UseInterventionDecisionOptions) => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clearError = useCallback(() => setError(null), []);

  const submitDecision = async (decision: string) => {
    if (!intervention) return;
    const trimmedNotes = notes.trim();
    if (DECISIONS_REQUIRING_NOTES.has(decision) && !trimmedNotes) {
      setError('Please add notes describing what the AI should change.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const response = await fetchWithTimeout(buildUrl(intervention.id), {
        method: 'PATCH',
        headers: await buildHeaders(),
        body: JSON.stringify({
          decision,
          ...(trimmedNotes ? { notes: trimmedNotes } : {}),
        }),
        timeout: 15000,
      });
      if (!response.ok) {
        const parsed = parseJsonSafely(await response.text());
        const message =
          extractOperationOutcomeText(parsed) ||
          parsed.message ||
          `Unable to submit decision (${response.status})`;
        throw new Error(String(message));
      }

      onSuccess({
        decision,
        notes: trimmedNotes,
        missionId: intervention.missionId,
      });
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Unable to submit decision. Please try again.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return { isSubmitting, error, clearError, submitDecision };
};
