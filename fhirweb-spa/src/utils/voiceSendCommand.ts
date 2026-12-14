export const ASSISTANT_NAME = 'Nova';
export const VOICE_SEND_SETTLE_MS = 900;

const VOICE_SEND_LEAD_IN = '(?:over to|thanks|thank you|okay|ok|hey)';
const VOICE_SEND_SUFFIX =
  '(?:over to you|over|please check|please send|go ahead|go|send it|send)';
const VOICE_NAME = `(?:${ASSISTANT_NAME}|novah|noba|nava)`;
const VOICE_SEND_PATTERN = new RegExp(
  `[\\s,.!?，。—-]*(?:\\b${VOICE_SEND_LEAD_IN}[\\s,]+${VOICE_NAME}\\b|\\b${VOICE_NAME}[\\s,.!?—-]+${VOICE_SEND_SUFFIX}\\b|发送)[\\s,.!?，。—-]*$`,
  'i',
);

export const joinRecognizedWords = (first: string, second: string) =>
  first && second ? `${first} ${second}` : first || second;

export const hasVoiceSendCommand = (text: string) =>
  VOICE_SEND_PATTERN.test(text);

export const stripVoiceSendCommand = (text: string) =>
  text.replace(VOICE_SEND_PATTERN, '').trim();
