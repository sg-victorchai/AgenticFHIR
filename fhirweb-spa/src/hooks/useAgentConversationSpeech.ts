import { useCallback, useRef } from 'react';
import { useBrowserVoiceInput } from './useBrowserVoiceInput';
import { useRealtimeSpeechToText } from './useRealtimeSpeechToText';
import { useSttConfig } from './useSttConfig';

interface UseAgentConversationSpeechOptions {
  enabled: boolean;
  paused: boolean;
  tenantId: string;
  accessToken?: string;
  input: string;
  setInput: (input: string) => void;
  onSendMessage: (text: string) => void | Promise<void>;
  onVoiceStart?: () => void;
}

export function useAgentConversationSpeech({
  enabled,
  paused,
  tenantId,
  accessToken,
  input,
  setInput,
  onSendMessage,
  onVoiceStart,
}: UseAgentConversationSpeechOptions) {
  const config = useSttConfig(enabled, tenantId, accessToken);
  const realtimeProvider = config.provider === 'realtime-api';
  const realtime = useRealtimeSpeechToText(
    enabled && realtimeProvider && !paused,
    setInput,
    tenantId,
    accessToken,
  );
  const browser = useBrowserVoiceInput({
    enabled: enabled && !realtimeProvider,
    paused,
    language: config.language,
    input,
    setInput,
    onSendMessage,
    onVoiceStart,
  });
  const current = useRef({
    config,
    realtimeProvider,
    realtime,
    browser,
    input,
  });
  current.current = { config, realtimeProvider, realtime, browser, input };

  const toggle = useCallback(() => {
    const state = current.current;
    if (state.config.loading || state.config.error) return;
    if (state.realtimeProvider) {
      const { realtime } = state;
      if (realtime.isFinalizing) return;
      if (realtime.isListening) realtime.stop();
      else realtime.start(state.input);
      return;
    }
    if (state.browser.voiceMode) state.browser.stop();
    else state.browser.start();
  }, []);

  const stop = useCallback((preserveVoiceMode = false) => {
    current.current.browser.stop(!preserveVoiceMode);
    current.current.realtime.stop(false);
  }, []);

  const abort = useCallback(() => {
    current.current.browser.abort();
    current.current.realtime.stop(false);
  }, []);

  return {
    config,
    realtimeProvider,
    speechSupported: realtimeProvider || browser.speechSupported,
    listening: browser.listening || realtime.isListening,
    voiceMode: browser.voiceMode,
    connecting: realtime.isConnecting,
    finalizing: realtime.isFinalizing,
    error: browser.error || realtime.error,
    toggle,
    stop,
    abort,
  };
}
