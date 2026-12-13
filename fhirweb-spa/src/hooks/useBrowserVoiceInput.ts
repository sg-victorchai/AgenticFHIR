import { useCallback, useEffect, useRef, useState } from 'react';
import {
  hasVoiceSendCommand,
  joinRecognizedWords,
  stripVoiceSendCommand,
  VOICE_SEND_SETTLE_MS,
} from '../utils/voiceSendCommand';

interface BrowserVoiceInputOptions {
  enabled: boolean;
  paused: boolean;
  language: string;
  input: string;
  setInput: (input: string) => void;
  onSendMessage: (text: string) => void | Promise<void>;
  onVoiceStart?: () => void;
}

const getSpeechRecognition = () =>
  typeof window === 'undefined'
    ? undefined
    : (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;

const isMobileDevice = () =>
  typeof navigator !== 'undefined' &&
  (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));

export const useBrowserVoiceInput = (options: BrowserVoiceInputOptions) => {
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const recognitionRef = useRef<any>(null);
  const settleTimerRef = useRef<ReturnType<typeof setTimeout>>();
  const [listening, setListening] = useState(false);
  const [voiceMode, setVoiceMode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const speechSupported = Boolean(getSpeechRecognition());

  const startListening = useCallback(() => {
    if (recognitionRef.current) return;
    const Recognition = getSpeechRecognition();
    if (!Recognition) return;
    const recognition = new Recognition();
    const { language, input, setInput: updateInput, onSendMessage } =
      optionsRef.current;
    recognition.lang =
      language === 'auto'
        ? typeof navigator === 'undefined'
          ? 'en-US'
          : navigator.language || 'en-US'
        : language;
    recognition.continuous = !isMobileDevice();
    recognition.interimResults = true;
    let committed = input.trim() ? input.trimEnd() : '';
    let lastFinal = '';
    let pendingSend: string | null = null;
    let settleTimer: ReturnType<typeof setTimeout> | undefined;
    const sendDictation = (text: string) => {
      clearTimeout(settleTimer);
      settleTimerRef.current = undefined;
      pendingSend = null;
      recognition.onresult = null;
      const message = stripVoiceSendCommand(text);
      updateInput('');
      if (message) void onSendMessage(message);
    };
    recognition.onresult = (event: any) => {
      clearTimeout(settleTimer);
      settleTimerRef.current = undefined;
      pendingSend = null;
      let interim = '';
      for (
        let index = event.resultIndex;
        index < event.results.length;
        index++
      ) {
        const text = String(event.results[index][0].transcript || '').trim();
        if (!text) continue;
        if (event.results[index].isFinal) {
          if (text !== lastFinal) {
            committed = joinRecognizedWords(committed, text);
            lastFinal = text;
          }
        } else {
          interim = joinRecognizedWords(interim, text);
        }
      }
      if (hasVoiceSendCommand(committed)) {
        sendDictation(committed);
        recognition.stop();
        return;
      }
      const visible = joinRecognizedWords(committed, interim);
      updateInput(visible);
      if (hasVoiceSendCommand(visible)) {
        pendingSend = visible;
        settleTimer = setTimeout(() => {
          if (!pendingSend) return;
          sendDictation(pendingSend);
          recognition.stop();
        }, VOICE_SEND_SETTLE_MS);
        settleTimerRef.current = settleTimer;
      }
    };
    recognition.onerror = (event: any) => {
      if (
        event.error === 'not-allowed' ||
        event.error === 'service-not-allowed'
      ) {
        setVoiceMode(false);
        setError(
          'Microphone access is blocked. Allow microphone access in your browser to use voice input.',
        );
      } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
        setVoiceMode(false);
        setError(`Voice input stopped (${event.error}). Please try again.`);
      }
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      if (pendingSend) sendDictation(pendingSend);
      setListening(false);
    };
    recognitionRef.current = recognition;
    setError(null);
    optionsRef.current.onVoiceStart?.();
    try {
      recognition.start();
      setListening(true);
    } catch {
      recognitionRef.current = null;
      setVoiceMode(false);
      setError('Unable to start voice input. Please try again.');
    }
  }, []);

  const start = useCallback(() => {
    setVoiceMode(true);
    startListening();
  }, [startListening]);

  const stop = useCallback((endVoiceMode = true) => {
    if (endVoiceMode) setVoiceMode(false);
    recognitionRef.current?.stop();
  }, []);

  const abort = useCallback(() => {
    setVoiceMode(false);
    recognitionRef.current?.abort();
  }, []);

  useEffect(() => {
    if (!options.enabled) abort();
  }, [abort, options.enabled]);

  useEffect(() => {
    if (
      !options.enabled ||
      !voiceMode ||
      listening ||
      options.paused
    )
      return;
    startListening();
  }, [listening, options.enabled, options.paused, startListening, voiceMode]);

  useEffect(
    () => () => {
      clearTimeout(settleTimerRef.current);
      recognitionRef.current?.abort();
      recognitionRef.current = null;
    },
    [],
  );

  return { start, stop, abort, listening, voiceMode, speechSupported, error };
};