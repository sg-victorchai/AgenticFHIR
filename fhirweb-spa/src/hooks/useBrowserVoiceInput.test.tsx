import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VOICE_SEND_SETTLE_MS } from '../utils/voiceSendCommand';
import { useBrowserVoiceInput } from './useBrowserVoiceInput';

const recognition = {
  start: vi.fn(),
  stop: vi.fn(),
  abort: vi.fn(),
  lang: '',
  continuous: false,
  interimResults: false,
  onresult: null as ((event: any) => void) | null,
  onerror: null as ((event: any) => void) | null,
  onend: null as (() => void) | null,
};
const Recognition = vi.fn(function () {
  return recognition;
});

const createOptions = () => ({
  enabled: true,
  paused: false,
  language: 'en-GB',
  input: '',
  setInput: vi.fn(),
  onSendMessage: vi.fn(),
});

const emitResult = (transcript: string, isFinal: boolean) => {
  recognition.onresult?.({
    resultIndex: 0,
    results: [{ 0: { transcript }, isFinal }],
  });
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('SpeechRecognition', undefined);
  vi.stubGlobal('webkitSpeechRecognition', undefined);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('useBrowserVoiceInput', () => {
  it('reports unsupported recognition and does not enter voice mode', () => {
    const { result } = renderHook(() => useBrowserVoiceInput(createOptions()));

    act(() => result.current.start());

    expect(result.current.speechSupported).toBe(false);
    expect(result.current.voiceMode).toBe(true);
    expect(result.current.listening).toBe(false);
    expect(Recognition).not.toHaveBeenCalled();
  });

  it('sends a finalized voice command using the shared command grammar', () => {
    const options = createOptions();
    vi.stubGlobal('SpeechRecognition', Recognition);
    const { result } = renderHook(() => useBrowserVoiceInput(options));

    act(() => result.current.start());
    act(() => emitResult('Review medications, Nova, over to you', true));

    expect(options.setInput).toHaveBeenLastCalledWith('');
    expect(options.onSendMessage).toHaveBeenCalledExactlyOnceWith(
      'Review medications',
    );
    expect(recognition.stop).toHaveBeenCalledOnce();
  });

  it('settles an interim send command after the shared interval', () => {
    vi.useFakeTimers();
    const options = createOptions();
    vi.stubGlobal('SpeechRecognition', Recognition);
    const { result } = renderHook(() => useBrowserVoiceInput(options));

    act(() => result.current.start());
    act(() => emitResult('Please review my medications, Nova, send it', false));

    expect(options.setInput).toHaveBeenLastCalledWith(
      'Please review my medications, Nova, send it',
    );
    expect(options.onSendMessage).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(VOICE_SEND_SETTLE_MS - 1));
    expect(options.onSendMessage).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));

    expect(options.onSendMessage).toHaveBeenCalledExactlyOnceWith(
      'Please review my medications',
    );
    expect(recognition.stop).toHaveBeenCalledOnce();
  });

  it('reports microphone errors and exits voice mode', () => {
    vi.stubGlobal('SpeechRecognition', Recognition);
    const { result } = renderHook(() => useBrowserVoiceInput(createOptions()));

    act(() => result.current.start());
    act(() => recognition.onerror?.({ error: 'not-allowed' }));

    expect(result.current.error).toMatch(/Microphone access is blocked/);
    expect(result.current.voiceMode).toBe(false);
  });

  it('aborts recognition and clears pending settle work on unmount', () => {
    vi.useFakeTimers();
    const options = createOptions();
    vi.stubGlobal('SpeechRecognition', Recognition);
    const { result, unmount } = renderHook(() => useBrowserVoiceInput(options));

    act(() => result.current.start());
    act(() => emitResult('Nova, send it', false));
    unmount();
    act(() => vi.advanceTimersByTime(VOICE_SEND_SETTLE_MS));

    expect(recognition.abort).toHaveBeenCalledOnce();
    expect(options.onSendMessage).not.toHaveBeenCalled();
  });
});
