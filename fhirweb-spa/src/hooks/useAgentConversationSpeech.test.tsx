import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useBrowserVoiceInput } from './useBrowserVoiceInput';
import { useRealtimeSpeechToText } from './useRealtimeSpeechToText';
import { useSttConfig } from './useSttConfig';
import { useAgentConversationSpeech } from './useAgentConversationSpeech';

vi.mock('./useBrowserVoiceInput', () => ({
  useBrowserVoiceInput: vi.fn(),
}));
vi.mock('./useRealtimeSpeechToText', () => ({
  useRealtimeSpeechToText: vi.fn(),
}));
vi.mock('./useSttConfig', () => ({ useSttConfig: vi.fn() }));

const configRetry = vi.fn();
const browser = {
  start: vi.fn(),
  stop: vi.fn(),
  abort: vi.fn(),
  listening: false,
  voiceMode: false,
  speechSupported: true,
  error: null,
};
const realtime = {
  start: vi.fn(),
  stop: vi.fn(),
  isListening: false,
  isConnecting: false,
  isFinalizing: false,
  error: null,
};
let provider: 'browser' | 'realtime-api';

beforeEach(() => {
  vi.clearAllMocks();
  provider = 'browser';
  vi.mocked(useSttConfig).mockImplementation(() => ({
    provider,
    language: 'en-GB',
    loading: false,
    error: null,
    retry: configRetry,
  }));
  vi.mocked(useBrowserVoiceInput).mockReturnValue(browser);
  vi.mocked(useRealtimeSpeechToText).mockReturnValue(realtime);
});

afterEach(() => cleanup());

const options = {
  enabled: true,
  paused: false,
  tenantId: 'tenant-1',
  accessToken: 'token-1',
  input: 'typed text',
  setInput: vi.fn(),
  onSendMessage: vi.fn(),
};

describe('useAgentConversationSpeech', () => {
  it('switches the enabled implementation when the configured provider changes', () => {
    const { rerender } = renderHook(() => useAgentConversationSpeech(options));

    expect(vi.mocked(useBrowserVoiceInput).mock.lastCall?.[0].enabled).toBe(
      true,
    );
    expect(vi.mocked(useRealtimeSpeechToText).mock.lastCall?.[0]).toBe(false);

    provider = 'realtime-api';
    rerender();

    expect(vi.mocked(useBrowserVoiceInput).mock.lastCall?.[0].enabled).toBe(
      false,
    );
    expect(vi.mocked(useRealtimeSpeechToText).mock.lastCall?.[0]).toBe(true);
  });

  it('routes toggle to start or stop for the selected provider', () => {
    const { result, rerender } = renderHook(() =>
      useAgentConversationSpeech(options),
    );

    act(() => result.current.toggle());
    expect(browser.start).toHaveBeenCalledOnce();

    browser.voiceMode = true;
    rerender();
    act(() => result.current.toggle());
    expect(browser.stop).toHaveBeenCalledOnce();

    provider = 'realtime-api';
    rerender();
    act(() => result.current.toggle());
    expect(realtime.start).toHaveBeenCalledExactlyOnceWith('typed text');

    realtime.isListening = true;
    rerender();
    act(() => result.current.toggle());
    expect(realtime.stop).toHaveBeenCalledOnce();
  });

  it('preserves config retry and stops both implementations when aborted', () => {
    const { result } = renderHook(() => useAgentConversationSpeech(options));

    expect(result.current.config.retry).toBe(configRetry);
    act(() => result.current.abort());

    expect(browser.abort).toHaveBeenCalledOnce();
    expect(realtime.stop).toHaveBeenCalledExactlyOnceWith(false);
  });
});
