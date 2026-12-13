import { useEffect, useState } from 'react';
import { streamOnboardingSession } from '../../services/configuredAssetsService';

const wait = (milliseconds: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timeout = setTimeout(resolve, milliseconds);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timeout);
        resolve();
      },
      { once: true },
    );
  });

export function useOnboardingConnection(
  sessionId: string | undefined,
  complete: boolean,
  onError: (message: string | null) => void,
  onSessionError: (message: string | null) => void,
) {
  const [streaming, setStreaming] = useState(false);
  useEffect(() => {
    if (!sessionId || complete) return;
    const controller = new AbortController();
    let active = true;
    let retry = 0;
    const onKeepaliveEvent = (event: { type: string; data: string }) => {
      switch (event.type) {
        case 'connected':
          setStreaming(true);
          onError(null);
          break;
        case 'ping':
          break;
        case 'error':
          onSessionError(
            event.data || 'The onboarding session is unavailable.',
          );
          setStreaming(false);
          break;
        default:
          break;
      }
    };
    const connect = async () => {
      while (active && !controller.signal.aborted) {
        try {
          setStreaming(false);
          await streamOnboardingSession(
            sessionId,
            onKeepaliveEvent,
            controller.signal,
          );
          retry = 0;
        } catch (failure) {
          if (controller.signal.aborted) break;
          onError(
            failure instanceof Error
              ? failure.message
              : 'Onboarding stream disconnected.',
          );
        }
        if (!active || controller.signal.aborted) break;
        setStreaming(false);
        onError('Reconnecting to the onboarding session…');
        await wait(Math.min(1000 * 2 ** retry++, 30000), controller.signal);
      }
    };
    onError(null);
    setStreaming(false);
    void connect();
    return () => {
      active = false;
      controller.abort();
    };
  }, [sessionId, complete, onError, onSessionError]);
  return streaming;
}
