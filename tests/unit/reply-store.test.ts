import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readReply, recordReply, stopReply } from '@/app/api/agent/reply-store';

const store = new Map<string, string[]>();

const commands: Record<string, (key: string, ...args: string[]) => unknown> = {
  rpush: (key, item) => store.set(key, [...(store.get(key) ?? []), item]).get(key)!.length,
  rpushx: (key, item) => (store.has(key) ? commands.rpush(key, item) : 0),
  lrange: (key, from) => (store.get(key) ?? []).slice(Number(from)),
  eval: (_script, _count, key, claimKey) => {
    if (store.has(claimKey)) return 0;
    store.set(claimKey, ['1']);
    return commands.rpush(key, '');
  },
  expire: () => 1,
  del: (key) => Number(store.delete(key)),
  set: (key, value) => store.set(key, [value]) && 'OK',
};
const run = ([name, ...args]: string[]) => ({ result: commands[name.toLowerCase()](...(args.map(String) as [string])) });

const DONE = 'data: [DONE]\n\n';
async function record(callbacks: Parameters<typeof recordReply>[2] = createCallbacks()) {
  const recording = await recordReply('ann', 'reply', callbacks);
  if (!recording || recording === 'refused') throw new Error('The reply was not recorded');
  return recording;
}
const createCallbacks = () => ({ onStop: vi.fn(), onLost: vi.fn() });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv('KV_REST_API_URL', 'https://store.upstash.io');
  vi.stubEnv('KV_REST_API_TOKEN', 'token');
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    return Response.json(Array.isArray(body[0]) ? body.map(run) : run(body));
  });
});

afterEach(() => {
  store.clear();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function readAll(visitorId: string) {
  const stream = await readReply(visitorId, 'reply');
  let text = '';
  const reading = stream?.pipeTo(new WritableStream({ write: (part) => void (text += part) }));
  await vi.advanceTimersByTimeAsync(15_000);
  await reading;
  return stream && text;
}

it('gives a reply back whole after it ended, and only to the visitor who asked for it', async () => {
  const recording = await record();
  await recording.store(ReadableStream.from(['one ', 'two ', DONE]) as ReadableStream<string>);
  expect(await readAll('ann')).toBe(`one two ${DONE}`);
  expect(await readAll('bob')).toBeUndefined();
});

it('stops a running reply for its own visitor only, wherever the stop was sent from', async () => {
  const callbacks = createCallbacks();
  const recording = await record(callbacks);
  void recording.store(new ReadableStream());
  await stopReply('bob', 'reply');
  await vi.advanceTimersByTimeAsync(5000);
  expect(callbacks.onStop).not.toHaveBeenCalled();
  await stopReply('ann', 'reply');
  await vi.advanceTimersByTimeAsync(5000);
  expect(callbacks.onStop).toHaveBeenCalled();
});

it('refuses a reply whose stop reached the server first', async () => {
  await stopReply('ann', 'reply');
  expect(await recordReply('ann', 'reply', createCallbacks())).toBe('refused');
});

it('refuses a second request for the same reply while it runs and after it was stopped', async () => {
  const callbacks = createCallbacks();
  const { store: write } = await record(callbacks);
  const writing = write(new ReadableStream());
  expect(await recordReply('ann', 'reply', createCallbacks())).toBe('refused');
  await stopReply('ann', 'reply');
  expect(await recordReply('ann', 'reply', createCallbacks())).toBe('refused');
  await vi.advanceTimersByTimeAsync(5000);
  await writing;
  expect(callbacks.onStop).toHaveBeenCalled();
  expect(await readReply('ann', 'reply')).toBeUndefined();
});

it('ends a reply as cut off when the server writing it is gone', async () => {
  await record();
  expect(await readAll('ann')).toContain('"finishReason":"interrupted"');
});
