export interface ServerSentEvent {
  type: string;
  data: string;
}

interface ReadOptions {
  signal?: AbortSignal;
  // Whether to deliver a last event that the server did not terminate.
  flushAtEnd?: boolean;
}

/**
 * Reads a text/event-stream body, calling `onEvent` at the end of each block.
 * Blocks without data (such as keepalive comments) arrive with empty `data`.
 * Return `true` from `onEvent` to stop reading.
 */
export async function readServerSentEvents(
  body: ReadableStream<Uint8Array>,
  onEvent: (event: ServerSentEvent) => boolean | void,
  { signal, flushAtEnd = true }: ReadOptions = {},
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let type = 'message';
  let dataLines: string[] = [];

  const addLine = (line: string) => {
    if (line.startsWith('event:')) type = line.slice(6).trim();
    else if (line.startsWith('data:'))
      dataLines.push(line.slice(5).replace(/^ /, ''));
  };
  const dispatch = () => {
    const event = { type, data: dataLines.join('\n') };
    type = 'message';
    dataLines = [];
    return onEvent(event) === true;
  };

  while (!signal?.aborted) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (line) addLine(line);
      else if (dispatch()) return;
    }
  }

  if (!flushAtEnd) return;
  addLine(buffer);
  if (dataLines.length) dispatch();
}
