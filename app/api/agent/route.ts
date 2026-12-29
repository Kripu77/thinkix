import { createAnthropic, type AnthropicLanguageModelOptions } from '@ai-sdk/anthropic';
import {
  APICallError,
  convertToModelMessages,
  safeValidateUIMessages,
  stepCountIs,
  streamText,
  tool,
  type UIMessage,
} from 'ai';
import { z } from 'zod';
import { DEFAULT_MODEL, isModelId, toolSchemas, type ModelId } from '@thinkix/ai';
import { SYSTEM_PROMPT, boardContextSchema, formatBoardContext } from '@thinkix/ai/prompts';
import { webSearch } from '@thinkix/ai/tools';

const MAX_BODY_LENGTH = 2_000_000;
const MAX_OUTPUT_TOKENS = 32_000;
const MAX_SERVER_STEPS = 10;

const ANTHROPIC_OPTIONS = {
  thinking: {
    type: 'adaptive',
    display: 'summarized',
    blockBinding: { prefixMismatchBehavior: 'drop_block' },
  },
  effort: 'medium',
  cacheControl: { type: 'ephemeral' },
} satisfies AnthropicLanguageModelOptions;

const TOOLS = {
  draw: tool({
    description: toolSchemas.draw.description,
    inputSchema: toolSchemas.draw.parameters,
  }),
  run: tool({
    description: toolSchemas.run.description,
    inputSchema: toolSchemas.run.parameters,
  }),
  web_search: tool({
    description: toolSchemas.web_search.description,
    inputSchema: toolSchemas.web_search.parameters,
    execute: ({ query, numResults }) => webSearch(query, numResults),
  }),
};

const requestSchema = z.object({
  messages: z.array(z.unknown()).min(1),
  model: z.custom<ModelId>(isModelId).default(DEFAULT_MODEL),
});

const refuse = (status: number, error: string) => new Response(error, { status });

const readApiKey = () => process.env.ANTHROPIC_API_KEY?.trim();

function describeError(error: unknown): string {
  console.error('[agent]', error);
  if (!APICallError.isInstance(error)) return 'The assistant stopped unexpectedly. Try again.';

  switch (error.statusCode) {
    case 401:
    case 403:
      return 'Anthropic rejected the API key on the server. Check ANTHROPIC_API_KEY.';
    case 429:
      return 'Anthropic is limiting requests right now. Wait a moment, then try again.';
    case 529:
      return 'Anthropic is overloaded right now. Try again in a minute.';
    default:
      return 'The assistant could not answer. Try again.';
  }
}

function parseJson(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    return undefined;
  }
}

export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json({ isConfigured: Boolean(readApiKey()) });
}

export async function POST(request: Request) {
  const apiKey = readApiKey();
  if (!apiKey) return refuse(503, 'Set ANTHROPIC_API_KEY on the server to use the assistant.');

  const body = await request.text();
  if (body.length > MAX_BODY_LENGTH) {
    return refuse(413, 'This conversation is too long. Start a new chat.');
  }

  const parsed = requestSchema.safeParse(parseJson(body));
  if (!parsed.success) return refuse(400, 'The request is not valid.');

  const validated = await safeValidateUIMessages({
    messages: parsed.data.messages,
    dataSchemas: { context: boardContextSchema },
  });
  // The AI SDK downloads linked files from this server, so a client could reach private addresses.
  const isForbidden = ({ role, parts }: UIMessage) =>
    role === 'system' || parts.some(({ type }) => type === 'file');
  if (!validated.success || validated.data.some(isForbidden)) {
    return refuse(400, 'The conversation is not valid. Start a new chat.');
  }

  const messages = await convertToModelMessages(validated.data, {
    tools: TOOLS,
    ignoreIncompleteToolCalls: true,
    convertDataPart: ({ data }) => ({
      type: 'text',
      text: formatBoardContext(boardContextSchema.parse(data)),
    }),
  });

  const result = streamText({
    model: createAnthropic({ apiKey })(parsed.data.model),
    system: SYSTEM_PROMPT,
    messages,
    tools: TOOLS,
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    stopWhen: stepCountIs(MAX_SERVER_STEPS),
    providerOptions: { anthropic: ANTHROPIC_OPTIONS },
    abortSignal: request.signal,
    onError: () => undefined,
  });

  return result.toUIMessageStreamResponse({ onError: describeError });
}
