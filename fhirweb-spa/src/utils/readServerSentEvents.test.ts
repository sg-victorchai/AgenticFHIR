import { describe, expect, it, vi } from 'vitest';
import { readServerSentEvents } from './readServerSentEvents';

const streamOf = (...chunks: string[]) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      chunks.forEach((chunk) =>
        controller.enqueue(new TextEncoder().encode(chunk)),
      );
      controller.close();
    },
  });

const collect = async (chunks: string[], options = {}) => {
  const events: { type: string; data: string }[] = [];
  await readServerSentEvents(
    streamOf(...chunks),
    (event) => {
      events.push(event);
    },
    options,
  );
  return events;
};

describe('readServerSentEvents', () => {
  it('reads named and unnamed events split across chunks and CRLF', async () => {
    expect(
      await collect(['event: tok', 'en\r\ndata: Hel', 'lo\r\n\r\ndata: x\n\n']),
    ).toEqual([
      { type: 'token', data: 'Hello' },
      { type: 'message', data: 'x' },
    ]);
  });

  it('joins multiple data lines and strips only one leading space', async () => {
    expect(await collect(['data:  indented\ndata:second\n\n'])).toEqual([
      { type: 'message', data: ' indented\nsecond' },
    ]);
  });

  it('delivers an unterminated last event by default', async () => {
    expect(await collect(['event: done\ndata: end'])).toEqual([
      { type: 'done', data: 'end' },
    ]);
  });

  it('can drop an unterminated last event', async () => {
    expect(await collect(['data: end\n'], { flushAtEnd: false })).toEqual([]);
  });

  it('stops when the handler returns true', async () => {
    const handler = vi.fn(() => true);
    await readServerSentEvents(streamOf('data: a\n\ndata: b\n\n'), handler);
    expect(handler).toHaveBeenCalledOnce();
  });

  it('reads nothing once aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    expect(
      await collect(['data: a\n\n'], {
        signal: controller.signal,
        flushAtEnd: false,
      }),
    ).toEqual([]);
  });

  it('lets a handler error reach the caller', async () => {
    await expect(
      readServerSentEvents(streamOf('data: a\n\n'), () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
  });
});
