// @vitest-environment jsdom
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { USAGE_HEADER, type AssistantUsage } from '@thinkix/ai';
import { GET, POST } from '@/app/api/agent/route';
import { openRequest, type Person } from '@/app/api/allowance';
import { MONTHLY_LIMITS } from '@/app/api/allowance/limits';
import { readPerson } from '@/app/api/auth/auth';
import { aiHolds, aiLedger, aiUsage } from '@/app/api/db/ai-schema';
import { user } from '@/app/api/db/auth-schema';
import { connectDatabase } from '@/app/api/db/client';

const pending: Promise<unknown>[] = [];
vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/server')>()),
  after: (work: Promise<unknown>) => pending.push(work),
}));
vi.mock('@/app/api/auth/auth', () => ({ readPerson: vi.fn() }));

const STORE_URL = 'https://store.upstash.io';
const ANSWER_COST = 100_000n;
const store = new Map<string, number>();
const claims = new Set<string>();
const countListeners = vi.fn(() => 1);
const askModel = vi.fn<(signal?: AbortSignal | null) => Promise<Response>>();
const getPerson = vi.fn<() => Person>();

const answerStore = (commands: string[][]) =>
  commands.map(([name, ...args]) => {
    if (name === 'mget') return { result: args.map((key) => store.get(key) ?? null) };
    if (name === 'incrby') store.set(args[0], (store.get(args[0]) ?? 0) + Number(args[1]));
    if (name === 'rpushx') return { result: countListeners() };
    if (args[0]?.includes("'NX'")) {
      const isNew = !claims.has(args[2]);
      claims.add(args[2]);
      return { result: isNew ? 1 : 0 };
    }
    return { result: name === 'evalsha' || name === 'eval' ? [0, 60] : 1 };
  });

const toSse = (events: object[]) => events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join('');
const start = {
  type: 'message_start',
  message: {
    id: 'msg', type: 'message', role: 'assistant', model: 'any', content: [], stop_reason: null, stop_sequence: null,
    usage: { input_tokens: 500, output_tokens: 1 },
  },
};
const finish = (output_tokens: number, stop_reason: string) => [
  { type: 'content_block_stop', index: 0 },
  { type: 'message_delta', delta: { stop_reason, stop_sequence: null }, usage: { output_tokens } },
  { type: 'message_stop' },
];
const say = (text: string) => [
  { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
  { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } },
];
const search = [
  { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'search', name: 'web_search', input: {} } },
  { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '{"query":"cats"}' } },
];
const answerWith = (events: object[]) => async () =>
  new Response(toSse([start, ...events]), { headers: { 'content-type': 'text/event-stream' } });
const speakUntilStopped = async (signal?: AbortSignal | null) =>
  new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(toSse([start, ...say('Once upon a time')])));
        signal?.addEventListener('abort', () => controller.error(signal.reason));
      },
    }),
    { headers: { 'content-type': 'text/event-stream' } },
  );

interface Sending {
  cookie?: string;
  replyId?: string;
  signal?: AbortSignal;
  messages?: object[];
}
const send = ({ cookie = '', replyId, signal, messages }: Sending = {}) =>
  POST(
    new Request('http://localhost/api/agent', {
      method: 'POST',
      signal,
      headers: { cookie, 'x-forwarded-for': '203.0.113.7' },
      body: JSON.stringify({ replyId, messages: messages ?? [{ id: '1', role: 'user', parts: [{ type: 'text', text: 'Hi' }] }] }),
    }),
  );
const readHeader = (response: Response): AssistantUsage => JSON.parse(String(response.headers.get(USAGE_HEADER)));
async function readUntil(response: Response, text: string) {
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  const read: (string | undefined)[] = [];
  while (!read.join('').includes(text)) read.push((await reader.read()).value);
  return reader;
}
const settle = async () => {
  while (pending.length > 0) await Promise.all(pending.splice(0));
};
const readRows = () =>
  connectDatabase()
    .select({ kind: aiLedger.kind, attempt: aiLedger.attempt, outcome: aiLedger.outcome, cost: aiLedger.cost })
    .from(aiLedger)
    .innerJoin(aiUsage, eq(aiUsage.id, aiLedger.usageId))
    .where(eq(aiUsage.personId, getPerson().id))
    .orderBy(aiLedger.step, aiLedger.attempt);
const countHolds = async () =>
  (await connectDatabase().select().from(aiHolds).innerJoin(aiUsage, eq(aiUsage.id, aiHolds.usageId)).where(eq(aiUsage.personId, getPerson().id))).length;

async function spend(cost: bigint) {
  await openRequest(getPerson(), 1n).then((opened) => opened.status === 'open' && opened.request.close());
  await connectDatabase().update(aiUsage).set({ used: cost }).where(eq(aiUsage.personId, getPerson().id));
}

describe.skipIf(!process.env.TEST_DATABASE_URL)('/api/agent with a monthly allowance', () => {
  beforeAll(() => {
    const settings = {
      DATABASE_URL: process.env.TEST_DATABASE_URL,
      NODE_ENV: 'production',
      ANTHROPIC_API_KEY: 'key',
      EXA_API_KEY: '',
      DAILY_AI_LIMIT_USD: '3',
      VISITOR_SECRET: 'a-secret-that-is-only-for-this-test',
      KV_REST_API_URL: STORE_URL,
      KV_REST_API_TOKEN: 'token',
    };
    for (const [name, value] of Object.entries(settings)) vi.stubEnv(name, value);
    vi.stubGlobal('fetch', async (url: string | URL, init?: RequestInit) => {
      if (!String(url).startsWith(STORE_URL)) return askModel(init?.signal);
      const body = JSON.parse(String(init?.body));
      return Response.json(Array.isArray(body[0]) ? answerStore(body) : answerStore([body])[0]);
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  beforeEach(() => {
    getPerson.mockReturnValue({ plan: 'guest', id: `anon_${randomUUID()}` });
    vi.mocked(readPerson).mockImplementation(async () => getPerson());
    askModel.mockReset().mockImplementation(answerWith([...say('Hello'), ...finish(100, 'end_turn')]));
    store.clear();
    countListeners.mockReturnValue(1);
  });

  afterEach(settle);

  afterAll(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('has charged the reply and given its hold back before the browser sees the end', async () => {
    const response = await send();
    expect(readHeader(response)).toMatchObject({ plan: 'guest', usedShare: 0, messagesLeft: 86, isLongChat: false });
    const reader = await readUntil(response, '"type":"finish"');

    expect(await countHolds()).toBe(0);
    expect(await readRows()).toEqual([{ kind: 'model', attempt: 1, outcome: 'finished', cost: ANSWER_COST }]);
    await reader.cancel();
    const { usage } = await (await GET(new Request('http://localhost/api/agent'))).json();
    expect(usage.usedShare).toBeCloseTo(0.001);
  });

  it('charges once for a call that failed and was tried again', async () => {
    askModel.mockResolvedValueOnce(Response.json({}, { status: 529, headers: { 'retry-after-ms': '1' } }));
    await (await send()).text();
    await settle();
    expect(await readRows()).toEqual([
      { kind: 'model', attempt: 1, outcome: 'failed', cost: 0n },
      { kind: 'model', attempt: 2, outcome: 'finished', cost: ANSWER_COST },
    ]);
  });

  it('charges a reply once, and leaves no hold, when the browser goes away', async () => {
    askModel.mockImplementation(speakUntilStopped);
    const browser = new AbortController();
    await readUntil(await send({ signal: browser.signal }), 'Once');
    browser.abort();
    await settle();

    const [row, ...others] = await readRows();
    expect(row).toMatchObject({ kind: 'model', outcome: 'stopped' });
    expect(row.cost).toBeGreaterThan(0n);
    expect(others).toEqual([]);
    expect(await countHolds()).toBe(0);
  });

  it('has charged a stopped reply and given its hold back by the time the server may sleep', async () => {
    askModel.mockImplementation(speakUntilStopped);
    countListeners.mockReturnValue(0);
    const response = await send({ replyId: randomUUID() });
    void response.text();
    await pending[0];
    expect(await readRows()).toMatchObject([{ kind: 'model', outcome: 'stopped' }]);
    expect(await countHolds()).toBe(0);
  });

  it('still charges and gives the hold back when the database fails once at each', async () => {
    const database = connectDatabase();
    const save = vi.spyOn(database, 'transaction');
    const release = vi.spyOn(database, 'delete');
    const response = await send();
    save.mockRejectedValueOnce(new Error('lost'));
    release.mockImplementationOnce(() => {
      throw new Error('lost');
    });
    await response.text();
    expect(await readRows()).toHaveLength(1);
    expect(await countHolds()).toBe(0);
    save.mockRestore();
    release.mockRestore();
  });

  it('keeps the hold until a search that was running at Stop is charged', async () => {
    vi.stubEnv('EXA_API_KEY', 'key');
    const searching = Promise.withResolvers<Response>();
    askModel
      .mockImplementationOnce(answerWith([...search, ...finish(20, 'tool_use')]))
      .mockImplementationOnce(() => searching.promise);
    const stop = new AbortController();
    void (await send({ signal: stop.signal })).text().catch(() => undefined);
    await vi.waitFor(() => expect(askModel).toHaveBeenCalledTimes(2));
    stop.abort();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(await countHolds()).toBe(1);

    searching.resolve(Response.json({ results: [] }));
    await settle();
    expect(await readRows()).toHaveLength(2);
    expect(await countHolds()).toBe(0);
    vi.stubEnv('EXA_API_KEY', '');
  });

  it('neither charges nor holds for a reply id sent twice', async () => {
    const replyId = randomUUID();
    const response = await send({ replyId });
    await response.text();
    await settle();
    const cookie = String(response.headers.get('set-cookie')).split(';')[0];
    expect((await send({ cookie, replyId })).status).toBe(409);
    expect(await readRows()).toHaveLength(1);
    expect(await countHolds()).toBe(0);
  });

  it('gives the hold back when the conversation is not valid', async () => {
    expect((await send({ messages: [{ role: 'user' }] })).status).toBe(400);
    expect(await countHolds()).toBe(0);
  });

  it('lets one tab have the last of the month, then says when it starts again', async () => {
    await spend(MONTHLY_LIMITS.guest - 50_000n);
    askModel.mockImplementation(speakUntilStopped);
    const browser = new AbortController();
    const first = await send({ signal: browser.signal });
    const second = await send();
    expect([first.status, second.status]).toEqual([200, 409]);
    expect(await second.text()).toContain('still running');
    browser.abort();
    await settle();

    const refused = await send();
    expect(refused.status).toBe(429);
    expect(readHeader(refused).usedShare).toBeGreaterThanOrEqual(1);
    expect(Number(refused.headers.get('retry-after'))).toBeGreaterThan(27 * 86_400);
  });

  it('ends a request that has used its hold instead of asking the model again', async () => {
    await spend(MONTHLY_LIMITS.guest - 50_000n);
    askModel.mockImplementation(answerWith([...search, ...finish(100, 'tool_use')]));
    await (await send()).text();
    expect(askModel).toHaveBeenCalledTimes(1);
  });

  it('shares a day between guests at one address, but not with someone who signed in', async () => {
    const day = new Date().toISOString().slice(0, 10);
    await (await send()).text();
    await settle();
    const [address] = [...store.keys()].filter((key) => key.startsWith(`thinkix:local:cost:${day}:`));
    expect(store.get(address)).toBe(Number(ANSWER_COST));
    store.set(address, 400_000_000);

    getPerson.mockReturnValue({ plan: 'guest', id: `anon_${randomUUID()}` });
    const refused = await send();
    expect(refused.status).toBe(401);

    const id = randomUUID();
    await connectDatabase().insert(user).values({ id, name: 'Sam', email: `${id}@example.com` });
    getPerson.mockReturnValue({ plan: 'free', id, userId: id, since: new Date() });
    await (await send()).text();
    await settle();
    expect(store.get(address)).toBe(400_000_000);
  });
});
