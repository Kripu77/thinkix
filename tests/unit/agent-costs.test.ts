// @vitest-environment jsdom
import { createAnthropic } from '@ai-sdk/anthropic';
import { isStepCount, streamText, tool, wrapLanguageModel, type ModelMessage } from 'ai';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createMeter, MODEL, sizeRequest, type OnStep } from '@/app/api/agent/models';
import { priceTokens } from '@/app/api/agent/models/prices';

const fetchMock = vi.fn<typeof fetch>();
const PROMPT = 'Draw a flow for a new customer';

const IMAGE = 'A'.repeat(900_000);
const MOST_IMAGE_TOKENS = 4784;

const toSse = (events: object[]) => events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join('');
const start = (usage: object) => ({
  type: 'message_start',
  message: { id: 'msg', type: 'message', role: 'assistant', model: 'any', content: [], stop_reason: null, stop_sequence: null, usage },
});
const say = (text: string) => [
  { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
  { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } },
];
const end = (usage: object, stop_reason = 'end_turn') => [
  { type: 'content_block_stop', index: 0 },
  { type: 'message_delta', delta: { stop_reason, stop_sequence: null }, usage },
  { type: 'message_stop' },
];
const PROMPT_USAGE = {
  input_tokens: 20,
  cache_read_input_tokens: 300,
  cache_creation_input_tokens: 1000,
  cache_creation: { ephemeral_5m_input_tokens: 400, ephemeral_1h_input_tokens: 600 },
  output_tokens: 1,
};
const PROMPT_COST = 20n * 100n + 300n * 10n + 400n * 125n + 600n * 200n;
const PROMPT_TOKENS = { input: 20, cacheRead: 300, cacheWrite5m: 400, cacheWrite1h: 600 };
const reply = (usage: object = {}) => [start(PROMPT_USAGE), ...say('Done'), ...end({ output_tokens: 7, ...usage })];

const stream = (events: object[], finish: (controller: ReadableStreamDefaultController) => void = (it) => it.close()) =>
  new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(toSse(events)));
      },
      pull: finish,
    }),
    { headers: { 'content-type': 'text/event-stream' } },
  );
const refuseWith = (status: number) =>
  Response.json({ type: 'error', error: { type: 'error', message: 'no' } }, { status, headers: { 'retry-after-ms': '1' } });

const NEW_CHAT: ModelMessage[] = [{ role: 'user', content: PROMPT }];

function ask({ model = MODEL, messages = NEW_CHAT, onStep = vi.fn<OnStep>(async () => {}), search = vi.fn(async () => ({})) } = {}) {
  const meter = createMeter(model, onStep);
  const stop = new AbortController();
  const result = streamText({
    model: wrapLanguageModel({ model: createAnthropic({ apiKey: 'key' })(model.id), middleware: meter.middleware }),
    messages,
    tools: { look: tool({ inputSchema: z.object({}), execute: () => meter.search(search) }) },
    stopWhen: isStepCount(3),
    abortSignal: stop.signal,
    onError: () => undefined,
  });
  return { result, stop, records: () => onStep.mock.calls.flat(2), onStep };
}

beforeEach(() => vi.stubGlobal('fetch', fetchMock));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe('what a call costs', () => {
  it.each([
    [100_000, 99_990n * 100n + 10n * 10n + 500n],
    [100_001, 5n * (99_991n * 100n + 10n * 10n + 500n)],
  ])('counts cached tokens towards the long price: %i in the prompt', (prompt, cost) => {
    const tokens = { input: prompt - 10, cacheRead: 10, cacheWrite5m: 0, cacheWrite1h: 0, output: 1 };
    expect(priceTokens(MODEL.prices[0], [tokens])).toBe(cost);
  });

  it('rounds up once for the whole row when a price is not whole', () => {
    const [list] = MODEL.prices;
    const prices = { ...list, nanoDollarsPerThousand: { ...list.nanoDollarsPerThousand, input: 500n, output: 500n } };
    const tokens = { input: 1, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0, output: 1 };
    expect(priceTokens(prices, [tokens])).toBe(1n);
    expect(priceTokens(prices, [tokens, tokens, { ...tokens, output: 0 }])).toBe(3n);
  });

  it('reads both kinds of cache write when there are no iterations', async () => {
    fetchMock.mockResolvedValueOnce(stream(reply()));
    const { result, records } = ask();
    await result.consumeStream();
    expect(records()).toMatchObject([
      { kind: 'model', tokens: { ...PROMPT_TOKENS, output: 7 }, cost: PROMPT_COST + 3500n, outcome: 'finished' },
    ]);
  });

  it('prices the summary and the answer after it each by its own prompt', async () => {
    const summary = {
      type: 'compaction',
      input_tokens: 1000,
      output_tokens: 2000,
      cache_read_input_tokens: 270_000,
      cache_creation_input_tokens: 30,
      cache_creation: { ephemeral_5m_input_tokens: 10, ephemeral_1h_input_tokens: 20 },
    };
    const iterations = [summary, { type: 'message', ...PROMPT_USAGE, output_tokens: 7 }];
    fetchMock.mockResolvedValueOnce(stream(reply({ iterations })));
    const { result, records } = ask();
    await result.consumeStream();

    expect(records()).toMatchObject([
      {
        step: 1,
        attempt: 1,
        kind: 'summary',
        tokens: { input: 1000, cacheRead: 270_000, cacheWrite5m: 10, cacheWrite1h: 20, output: 2000 },
        cost: 5n * (1000n * 100n + 270_000n * 10n + 10n * 125n + 20n * 200n + 2000n * 500n),
      },
      { step: 1, attempt: 1, kind: 'model', tokens: { ...PROMPT_TOKENS, output: 7 }, cost: PROMPT_COST + 3500n },
    ]);
  });
});

describe('what is held for a chat with images', () => {
  it('covers writing each one to the cache, without the long price for its letters', () => {
    const { isLongChat, mostItCanCost } = sizeRequest(MODEL, IMAGE.length * 3, [IMAGE, IMAGE, IMAGE]);
    const { cacheWrite5m, output } = MODEL.prices[0].nanoDollarsPerThousand;
    const most = (3n * BigInt(MOST_IMAGE_TOKENS) * cacheWrite5m + BigInt(MODEL.maxOutputTokens) * output) / 1000n;
    expect(isLongChat).toBe(false);
    expect(mostItCanCost).toBeGreaterThanOrEqual(most);
    expect(mostItCanCost).toBeLessThan(most * 2n);
  });
});

describe('dated prices', () => {
  const [now] = MODEL.prices;
  const model = {
    ...MODEL,
    prices: [
      { ...now, startsOn: '2027-02-01' },
      { ...now, startsOn: '2027-03-01' },
    ],
  };

  it.each([
    ['2027-02-28T23:59:59.999Z', '2027-02-01'],
    ['2027-03-01T00:00:00Z', '2027-03-01'],
  ])('uses the list for the day a call starts: %s', async (time, priceDate) => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(time) });
    fetchMock.mockImplementationOnce(async () => {
      vi.setSystemTime(new Date('2027-03-02'));
      return stream(reply());
    });
    const { result, records } = ask({ model });
    await result.consumeStream();
    expect(records()).toMatchObject([{ priceDate, startedAt: new Date(time) }]);
  });

  it('never calls a model that has no price yet', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-31T23:59:59Z') });
    const { result, records } = ask({ model });
    await result.consumeStream();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(records()).toEqual([]);
  });
});

describe('what is recorded', () => {
  it('counts a refused call as nothing, its retry as attempt 2, and what follows as new steps', async () => {
    const look = { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'look', name: 'look', input: {} } };
    fetchMock
      .mockResolvedValueOnce(refuseWith(529))
      .mockResolvedValueOnce(stream([start(PROMPT_USAGE), look, ...end({ output_tokens: 7 }, 'tool_use')]))
      .mockResolvedValueOnce(stream(reply()));
    const { result, records } = ask();
    await result.consumeStream();

    expect(records()).toMatchObject([
      { step: 1, kind: 'model', attempt: 1, cost: 0n, outcome: 'failed' },
      { step: 1, kind: 'model', attempt: 2, cost: PROMPT_COST + 3500n, outcome: 'finished' },
      { step: 2, kind: 'search', attempt: 1, cost: 7_000_000n, model: null, outcome: 'finished' },
      { step: 3, kind: 'model', attempt: 1, cost: PROMPT_COST + 3500n, outcome: 'finished' },
    ]);
  });

  it('does not charge for a search that failed', async () => {
    const onStep = vi.fn<OnStep>(async () => {});
    await createMeter(MODEL, onStep).search(async () => ({ error: 'Exa API error: 500' }));
    expect(onStep.mock.calls.flat(2)).toMatchObject([{ kind: 'search', cost: 0n, outcome: 'failed' }]);
  });

  it('is saved before the reply ends', async () => {
    const saving = Promise.withResolvers<void>();
    const onStep = vi.fn<OnStep>(() => saving.promise);
    fetchMock.mockResolvedValueOnce(stream(reply()));
    const { result } = ask({ onStep });
    const onEnd = vi.fn();
    const reading = Promise.resolve(result.consumeStream()).then(onEnd);
    await vi.waitFor(() => expect(onStep).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(onEnd).not.toHaveBeenCalled();
    saving.resolve();
    await reading;
  });
});

describe('a call that did not end by itself', () => {
  const HALF = 'नमस्ते'.repeat(5);
  const TEXT = HALF + HALF;
  const SPOKEN = Buffer.byteLength(TEXT) / 3;
  const partial = [start(PROMPT_USAGE), ...say(TEXT)];
  const overload = { type: 'error', error: { type: 'overloaded_error', message: 'busy' } };

  it.each([
    ['closed early', () => stream([start(PROMPT_USAGE), ...say(HALF), ...say(HALF).slice(1)])],
    ['lost its connection', () => stream(partial, (it) => void setTimeout(() => it.error(new Error('reset')), 5))],
    ['was told of an error', () => stream([...partial, overload])],
  ])('is charged once for what arrived when it %s', async (_name, answer) => {
    fetchMock.mockImplementation(async () => answer());
    const { result, records } = ask();
    await result.consumeStream();
    expect(records()).toMatchObject([
      { outcome: 'failed', tokens: { ...PROMPT_TOKENS, output: SPOKEN }, cost: PROMPT_COST + BigInt(SPOKEN) * 500n },
    ]);
    expect(records()).toHaveLength(1);
  });

  it('is charged once for what arrived when it was stopped', async () => {
    fetchMock.mockImplementation(async () => stream(partial, () => {}));
    const { result, stop, records } = ask();
    for await (const part of result.stream) if (part.type === 'text-delta') stop.abort();
    await vi.waitFor(() => expect(records()).toHaveLength(1));
    expect(records()).toMatchObject([{ outcome: 'stopped', tokens: { ...PROMPT_TOKENS, output: SPOKEN } }]);
  });

  it('is charged once when nobody reads it to the end', async () => {
    fetchMock.mockImplementation(async () => stream(partial, () => {}));
    const onStep = vi.fn<OnStep>(async () => {});
    const { middleware } = createMeter(MODEL, onStep);
    const model = wrapLanguageModel({ model: createAnthropic({ apiKey: 'key' })(MODEL.id), middleware });
    const call = await model.doStream({ prompt: [{ role: 'user', content: [{ type: 'text', text: PROMPT }] }] });
    const reader = call.stream.getReader();
    while ((await reader.read()).value?.type !== 'text-delta');
    await reader.cancel();
    expect(onStep.mock.calls.flat(2)).toMatchObject([{ tokens: { ...PROMPT_TOKENS, output: SPOKEN } }]);
  });

  it('is charged the full price for its prompt when it was stopped before any answer, whatever turns the browser sent', async () => {
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))),
    );
    const { result, stop, records } = ask({ messages: [...NEW_CHAT, { role: 'assistant', content: 'Done' }, ...NEW_CHAT] });
    const reading = result.consumeStream();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    stop.abort();
    await reading;
    await vi.waitFor(() => expect(records()).toHaveLength(1));
    const [{ tokens, outcome, cost }] = records();
    expect(outcome).toBe('stopped');
    expect(tokens.input).toBeGreaterThan(PROMPT.length / 3);
    expect(cost).toBe(BigInt(tokens.input) * 100n);
  });

  const image = { type: 'file' as const, mediaType: 'image/webp', data: { type: 'data' as const, data: IMAGE } };
  const opened = { type: 'content' as const, value: [image] };

  it.each([
    ['attached', { role: 'user' as const, content: [image] }],
    ['opened', { role: 'tool' as const, content: [{ type: 'tool-result' as const, toolCallId: 'look', toolName: 'run', output: opened }] }],
  ])('is charged for an %s image by what Claude counts, not by its letters, when it was stopped before any answer', async (_name, message) => {
    const params = { abortSignal: AbortSignal.timeout(5), prompt: [message] };
    const onStep = vi.fn<OnStep>(async () => {});
    const doStream = () => new Promise<never>((_resolve, reject) => params.abortSignal.addEventListener('abort', reject));
    const call = createMeter(MODEL, onStep).middleware.wrapStream?.({ doStream, doGenerate: vi.fn(), params, model: {} as never });
    await expect(call).rejects.toBeDefined();
    const [{ tokens }] = onStep.mock.calls.flat(2);
    expect(tokens.input).toBeGreaterThan(MOST_IMAGE_TOKENS);
    expect(tokens.input).toBeLessThan(MOST_IMAGE_TOKENS * 1.5);
  });

  it('is free when it was stopped before it was sent', async () => {
    const onStep = vi.fn<OnStep>(async () => {});
    const doStream = vi.fn();
    const params = { prompt: [], abortSignal: AbortSignal.abort() };
    const call = createMeter(MODEL, onStep).middleware.wrapStream?.({ doStream, doGenerate: vi.fn(), params, model: {} as never });
    await expect(call).rejects.toThrow();
    expect(doStream).not.toHaveBeenCalled();
    expect(onStep).not.toHaveBeenCalled();
  });
});
