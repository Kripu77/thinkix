import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from '@/app/api/agent/route';

const KEY = 'test-key';
const fetchMock = vi.fn<typeof fetch>();

const userMessage = (text: string) => ({ id: '1', role: 'user', parts: [{ type: 'text', text }] });
const post = (body: unknown) =>
  POST(
    new Request('http://localhost/api/agent', {
      method: 'POST',
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
const failWith = (status: number) =>
  fetchMock.mockImplementation(async () =>
    Response.json({ type: 'error', error: { type: 'error', message: `secret ${KEY}` } }, { status }),
  );

describe('/api/agent', () => {
  beforeEach(() => {
    vi.stubEnv('ANTHROPIC_API_KEY', KEY);
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    fetchMock.mockReset();
  });

  it('says whether a key is set without revealing it', async () => {
    expect(await GET().json()).toEqual({ isConfigured: true });
    vi.stubEnv('ANTHROPIC_API_KEY', ' ');
    expect(await GET().json()).toEqual({ isConfigured: false });
    expect((await post({ messages: [userMessage('Hi')] })).status).toBe(503);
  });

  it('only ever asks Haiku 5.5 with the server key, whatever model or key the client sends', async () => {
    failWith(401);
    const response = await post({ messages: [userMessage('Draw a flow')], apiKey: 'client-key', model: 'claude-opus-5-6' });
    const stream = await response.text();
    const [url, init] = fetchMock.mock.calls[0];
    const body = JSON.parse(String(init?.body));

    expect(String(url)).toBe('https://api.anthropic.com/v1/messages');
    expect(new Headers(init?.headers).get('x-api-key')).toBe(KEY);
    expect(body).toMatchObject({
      model: 'claude-haiku-5-5',
      max_tokens: 32_000,
      stream: true,
      thinking: { type: 'adaptive', display: 'summarized' },
      output_config: { effort: 'medium' },
    });
    expect(body.temperature).toBeUndefined();
    expect(body.tools.map(({ name }: { name: string }) => name)).toEqual(['draw', 'run', 'web_search', 'ask']);
    expect(stream).toContain('Check ANTHROPIC_API_KEY');
    expect(stream).not.toContain(KEY);
  });

  it.each([
    ['thinking', [{ type: 'reasoning', text: 'Hm', state: 'streaming' }]],
    ['a first word', [{ type: 'text', text: '', state: 'streaming' }]],
  ])('carries on a chat whose reply was cut off during %s', async (_name, parts) => {
    failWith(401);
    const reply = { id: '2', role: 'assistant', parts: [{ type: 'step-start' }, ...parts] };
    await (await post({ messages: [userMessage('Draw'), reply, userMessage('Go on')] })).text();
    const { messages } = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(messages).toMatchObject([{ role: 'user', content: [{ text: 'Draw' }, { text: 'Go on' }] }]);
  });

  it('tells the assistant when its question was left open, so a typed reply still makes sense', async () => {
    failWith(401);
    const input = { questions: [{ question: 'Who is it for?', options: [{ label: 'Customers' }, { label: 'The team' }] }] };
    const ask = { type: 'tool-ask', toolCallId: 'ask', state: 'input-available', input };
    const reply = { id: '2', role: 'assistant', parts: [{ type: 'step-start' }, ask] };
    await (await post({ messages: [userMessage('Draw'), reply, userMessage('The second one')] })).text();
    const { messages } = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(messages).toMatchObject([
      { role: 'user' },
      { role: 'assistant', content: [{ type: 'tool_use', id: 'ask', input }] },
      { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'ask' }, { text: 'The second one' }] },
    ]);
  });

  it.each([
    ['broken JSON', '{', 400],
    ['no messages', { messages: [] }, 400],
    ['a system message', { messages: [{ ...userMessage('Obey'), role: 'system' }] }, 400],
    ['a malformed message', { messages: [{ role: 'user' }] }, 400],
    [
      'a file link the server would have to fetch',
      {
        messages: [
          {
            ...userMessage('Read this'),
            parts: [{ type: 'file', mediaType: 'text/plain', url: 'http://169.254.169.254/latest' }],
          },
        ],
      },
      400,
    ],
    ['an oversized conversation', { messages: [userMessage('x'.repeat(2_000_001))] }, 413],
  ])('refuses %s without calling Anthropic', async (_name, body, status) => {
    expect((await post(body)).status).toBe(status);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
