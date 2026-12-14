import { useEffect, useRef, useState } from 'react';
import { sendOnboardingMessage } from '../../services/configuredAssetsService';
import { isInternalToolMessage } from './onboardingModel';

type TurnEvents = {
  onStart: () => void;
  onToken: (text: string) => void;
  onPhase: (sessionId: string) => void;
  onRefresh: (sessionId: string, incomplete: boolean) => void;
  onError: (message: string) => void;
};

export function useOnboardingTurn(
  sessionId: string | undefined,
  isStorage: boolean,
  events: TurnEvents,
) {
  const [sending, setSending] = useState(false);
  const [slowTurn, setSlowTurn] = useState(false);
  const activeTurn = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      activeTurn.current?.abort();
      activeTurn.current = null;
    },
    [],
  );

  const streamTurn = async (message: string, targetSessionId = sessionId) => {
    if (!targetSessionId || activeTurn.current) return;
    setSending(true);
    setSlowTurn(false);
    events.onStart();
    let turnCompleted = false;
    let turnFailed = false;
    let turnLimitReached = false;
    let stalled = false;
    const controller = new AbortController();
    activeTurn.current = controller;
    const responseTimer = window.setTimeout(
      () => setSlowTurn(true),
      isStorage ? 120000 : 30000,
    );
    let inactivityTimer: number | undefined;
    const resetInactivityTimer = () => {
      window.clearTimeout(inactivityTimer);
      inactivityTimer = window.setTimeout(() => {
        stalled = true;
        controller.abort();
      }, 45000);
    };
    resetInactivityTimer();
    try {
      await sendOnboardingMessage(
        targetSessionId,
        message,
        (event) => {
          if (controller.signal.aborted || activeTurn.current !== controller)
            return;
          resetInactivityTimer();
          if (event.type === 'ping') return;
          if (event.type === 'token') {
            if (!event.data.replace(/\u200b/g, '').trim()) return;
            if (isInternalToolMessage(event.data)) return;
            if (
              /^Session (?:timed out after \d+ seconds|reached max turns \(\d+\))\.$/.test(
                event.data.trim(),
              )
            ) {
              turnLimitReached = true;
              events.onError(
                'The AI turn ended before completion. Changes may have been partially applied; refresh the session and check the onboarding set and test results before continuing.',
              );
            }
            events.onToken(event.data);
          } else if (
            event.type === 'phase' ||
            event.type === 'servicechangeset'
          ) {
            events.onPhase(targetSessionId);
          } else if (event.type === 'done') {
            turnCompleted = true;
            const outcome = event.data.trim();
            const incomplete =
              turnLimitReached ||
              turnFailed ||
              (outcome !== '' && outcome !== 'completed');
            if (!turnFailed && outcome === 'timed_out') {
              events.onError(
                'The AI turn timed out before completion. Changes may have been partially applied; refresh the session and check the onboarding set and test results before continuing.',
              );
            } else if (!turnFailed && outcome === 'max_turns') {
              events.onError(
                'The AI turn reached its maximum number of steps before completion. Changes may have been partially applied; refresh the session and check the onboarding set and test results before continuing.',
              );
            } else if (!turnFailed && outcome && outcome !== 'completed') {
              events.onError(
                'The AI turn outcome is unrecognized. Refresh the session and check the onboarding set and test results before continuing.',
              );
            }
            events.onRefresh(targetSessionId, incomplete);
          } else if (event.type === 'error') {
            turnFailed = true;
            events.onError(
              `${event.data || 'The AI could not complete this turn.'} Refresh the session and check its results before sending another request.`,
            );
          }
        },
        controller.signal,
      );
      if (controller.signal.aborted && activeTurn.current === controller) {
        events.onError(
          `${stalled ? 'The AI connection stopped responding.' : 'Stopped waiting for the AI response.'} The server may still be working; refresh the session and check its results before sending another request.`,
        );
      } else if (
        !turnCompleted &&
        !turnFailed &&
        !turnLimitReached &&
        !controller.signal.aborted
      ) {
        events.onError(
          'The AI stream ended before the turn completed. The server may still be working; refresh the session and check its results before sending another request.',
        );
      }
    } catch (failure) {
      if (activeTurn.current === controller) {
        events.onError(
          controller.signal.aborted
            ? `${stalled ? 'The AI connection stopped responding.' : 'Stopped waiting for the AI response.'} The server may still be working; refresh the session and check its results before sending another request.`
            : `${failure instanceof Error ? failure.message : 'Unable to send message.'} The server may still be working; refresh the session and check its results before sending another request.`,
        );
      }
    } finally {
      window.clearTimeout(responseTimer);
      window.clearTimeout(inactivityTimer);
      if (activeTurn.current === controller) {
        activeTurn.current = null;
        setSlowTurn(false);
        setSending(false);
      }
    }
  };
  return {
    sending,
    slowTurn,
    streamTurn,
    stopTurn: () => activeTurn.current?.abort(),
  };
}
