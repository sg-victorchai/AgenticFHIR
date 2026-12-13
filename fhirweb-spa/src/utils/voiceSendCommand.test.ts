import { describe, expect, it } from 'vitest';
import {
  hasVoiceSendCommand,
  joinRecognizedWords,
  stripVoiceSendCommand,
  VOICE_SEND_SETTLE_MS,
} from './voiceSendCommand';

describe('voice send command', () => {
  it.each([
    'Please review this patient, Nova, over to you.',
    'Nova, please check',
    'over to Nova',
    'Review this patient 发送。',
  ])('recognizes and strips a trailing send command: %s', (transcript) => {
    expect(hasVoiceSendCommand(transcript)).toBe(true);
    expect(stripVoiceSendCommand(transcript)).not.toMatch(
      /发送|over to|please check/i,
    );
  });

  it('does not send on a bare assistant name or a non-trailing phrase', () => {
    expect(hasVoiceSendCommand('Review the patient, Nova')).toBe(false);
    expect(hasVoiceSendCommand('Nova, please check this then continue')).toBe(
      false,
    );
  });

  it('joins recognized fragments and exposes the interim settling interval', () => {
    expect(joinRecognizedWords('Review this', 'patient')).toBe(
      'Review this patient',
    );
    expect(joinRecognizedWords('', 'patient')).toBe('patient');
    expect(VOICE_SEND_SETTLE_MS).toBe(900);
  });
});
