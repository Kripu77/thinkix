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

  it('asks Haiku 5.5 by default with the server key, ignoring any key the client sends', async () => {
    failWith(401);
    const response = await post({ messages: [userMessage('Draw a flow')], apiKey: 'client-key' });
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
    expect(body.tools.map(({ name }: { name: string }) => name)).toEqual(['draw', 'run', 'web_search']);
    expect(stream).toContain('Check ANTHROPIC_API_KEY');
    expect(stream).not.toContain(KEY);
  });

  it.each([
    ['broken JSON', '{', 400],
    ['no messages', { messages: [] }, 400],
    ['an unknown model', { messages: [userMessage('Hi')], model: 'claude-opus-3' }, 400],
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
