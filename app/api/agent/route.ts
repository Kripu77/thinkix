import { createAnthropic, type AnthropicLanguageModelOptions } from '@ai-sdk/anthropic';
import {
  APICallError,
  convertToModelMessages,
  createUIMessageStreamResponse,
  isReasoningUIPart,
  isStaticToolUIPart,
  isStepCount,
  isTextUIPart,
  RetryError,
  safeValidateUIMessages,
  streamText,
  type SystemModelMessage,
  type TextStreamPart,
  tool,
  toUIMessageStream,
  type UIMessage,
  type UIMessageChunk,
} from 'ai';
import { after } from 'next/server';
import { z } from 'zod';
import { MODEL, USAGE_HEADER, toolSchemas, type AskOutput } from '@thinkix/ai';
import { COMPACTION_PROMPT, SYSTEM_PROMPT, boardContextSchema, formatBoardContext } from '@thinkix/ai/prompts';
import { webSearch } from '@thinkix/ai/tools';
import { resolveVisitor } from '../visitor';
import { recordReply } from './reply-store';
import { countStep, isUsageLimitReady, readUsage } from './usage-limit';

// Vercel refuses 4.5 MB itself, with an error nobody can read.
const MAX_BODY_BYTES = 4_300_000;
const MAX_OUTPUT_TOKENS = 32_000;
const MAX_CONTEXT_TOKENS = 500_000;
const COMPACT_AT_TOKENS = MAX_CONTEXT_TOKENS * 0.9;
const MAX_SERVER_STEPS = 10;
// Leaves time to end the reply properly before the host cuts it off at `maxDuration`.
const MAX_REPLY_MS = 285_000;

const ANTHROPIC_OPTIONS = {
  thinking: {
    type: 'adaptive',
    display: 'summarized',
    blockBinding: { prefixMismatchBehavior: 'drop_block' },
  },
  effort: 'medium',
  cacheControl: { type: 'ephemeral' },
  contextManagement: {
    edits: [
      {
        type: 'compact_20260112',
        trigger: { type: 'input_tokens', value: COMPACT_AT_TOKENS },
        instructions: COMPACTION_PROMPT,
      },
    ],
  },
} satisfies AnthropicLanguageModelOptions;

// The same for everyone, so a new chat reads what another person's chat wrote. Nothing personal may go in it.
const INSTRUCTIONS: SystemModelMessage = {
  role: 'system',
  content: SYSTEM_PROMPT,
  providerOptions: { anthropic: { cacheControl: { type: 'ephemeral', ttl: '1h' } } },
};

const TOOLS = {
  draw: tool({
    description: toolSchemas.draw.description,
    inputSchema: toolSchemas.draw.parameters,
    // The ids are for the browser, and a big drawing has hundreds.
    toModelOutput: ({ output }) => ({ type: 'json', value: { ...output, elementIds: undefined } }),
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
  ask: tool({
    description: toolSchemas.ask.description,
    inputSchema: toolSchemas.ask.parameters,
  }),
};

const requestSchema = z.object({
  messages: z.array(z.looseObject({ role: z.string() })).min(1),
  replyId: z.uuid().optional(),
});

const PART_TYPES = new Set(['text', 'reasoning', 'step-start', 'data-context']);
const TOOL_STATES = new Set(['input-streaming', 'input-available', 'output-available', 'output-error']);

// The AI SDK acts on other parts it accepts: it fetches linked files and runs tools the client says were approved.
const isWrittenHere = (part: UIMessage['parts'][number]) =>
  isStaticToolUIPart(part) ? TOOL_STATES.has(part.state) && !part.approval : PART_TYPES.has(part.type);

// Anthropic refuses a turn with nothing in it, which is what a reply cut off this early leaves behind.
const isCutOff = (part: UIMessage['parts'][number]) =>
  (isReasoningUIPart(part) && part.state === 'streaming') || (isTextUIPart(part) && !part.text.trim());

const NO_CHOICE: AskOutput & { note: string } = {
  answers: [],
  note: 'No choice was picked. The next message may hold the answer.',
};

const settleQuestions = (part: UIMessage['parts'][number]): UIMessage['parts'][number] =>
  part.type === 'tool-ask' && part.state === 'input-available'
    ? { ...part, state: 'output-available', output: NO_CHOICE }
    : part;

const refuse = (status: number, error: string) => new Response(error, { status });

const readApiKey = () => process.env.ANTHROPIC_API_KEY?.trim();

function describeError(error: unknown): string {
  console.error('[agent]', error);
  const cause = RetryError.isInstance(error) ? error.lastError : error;
  if (!APICallError.isInstance(cause)) return 'The assistant stopped unexpectedly. Try again.';

  switch (cause.statusCode) {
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
export const maxDuration = 300;

export async function GET(request: Request) {
  const visitor = resolveVisitor(request);
  if (!visitor || !readApiKey() || !isUsageLimitReady()) return Response.json({ isConfigured: false });

  const response = Response.json({ isConfigured: true, usage: await readUsage(visitor.id) });
  response.headers.append('Set-Cookie', visitor.setCookie);
  return response;
}

export async function POST(request: Request) {
  const visitor = resolveVisitor(request);
  if (!visitor) return refuse(503, 'Set VISITOR_SECRET on the server to use the assistant.');

  const response = await answer(request, visitor.id);
  response.headers.append('Set-Cookie', visitor.setCookie);
  return response;
}

async function answer(request: Request, visitorId: string): Promise<Response> {
  const apiKey = readApiKey();
  if (!apiKey) return refuse(503, 'Set ANTHROPIC_API_KEY on the server to use the assistant.');

  const body = await request.text();
  if (Buffer.byteLength(body) > MAX_BODY_BYTES) {
    return refuse(413, 'This conversation is too long. Start a new chat.');
  }

  const parsed = requestSchema.safeParse(parseJson(body));
  if (!parsed.success) return refuse(400, 'The request is not valid.');

  const { messages, replyId } = parsed.data;
  const { refusal, usage } = await countStep(request, visitorId, messages.at(-1)?.role === 'user');
  const response = refusal ?? (await streamReply(messages, apiKey, request.signal, visitorId, replyId));
  if (usage) response.headers.set(USAGE_HEADER, JSON.stringify(usage));
  return response;
}

const endAsCutOff = () =>
  new TransformStream<UIMessageChunk, UIMessageChunk>({
    transform(chunk, controller) {
      controller.enqueue(chunk.type === 'abort' ? { type: 'finish', finishReason: 'interrupted' } : chunk);
    },
  });

async function streamReply(
  history: unknown[],
  apiKey: string,
  connection: AbortSignal,
  visitorId: string,
  replyId: string | undefined,
): Promise<Response> {
  const validated = await safeValidateUIMessages({
    messages: history,
    dataSchemas: { context: boardContextSchema },
  });
  const isAllowed = ({ role, parts }: UIMessage) => role !== 'system' && parts.every(isWrittenHere);
  if (!validated.success || !validated.data.every(isAllowed)) {
    return refuse(400, 'The conversation is not valid. Start a new chat.');
  }

  const conversation = validated.data.map((message) => ({
    ...message,
    parts: message.parts.filter((part) => !isCutOff(part)).map(settleQuestions),
  }));
  const messages = await convertToModelMessages(conversation, {
    tools: TOOLS,
    ignoreIncompleteToolCalls: true,
    convertDataPart: ({ data }) => ({
      type: 'text',
      text: formatBoardContext(boardContextSchema.parse(data)),
    }),
  });

  const reply = new AbortController();
  const stop = () => reply.abort();
  const stopWithConnection = () => {
    if (connection.aborted) stop();
    connection.addEventListener('abort', stop);
  };
  const recording = replyId && (await recordReply(visitorId, replyId, { onStop: stop, onLost: stopWithConnection }));
  if (recording === 'refused') return refuse(409, 'This reply was already asked for. Send your message again.');
  if (!recording) stopWithConnection();

  const result = streamText({
    model: createAnthropic({ apiKey })(MODEL.id),
    instructions: INSTRUCTIONS,
    messages,
    tools: TOOLS,
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    stopWhen: isStepCount(MAX_SERVER_STEPS),
    providerOptions: { anthropic: ANTHROPIC_OPTIONS },
    abortSignal: AbortSignal.any([reply.signal, AbortSignal.timeout(MAX_REPLY_MS)]),
    onError: () => undefined,
  });

  // Chats keep every part, and version 6 of the AI SDK refuses this one, so it would break a rollback and open tabs.
  const stream = result.stream.pipeThrough(
    new TransformStream<TextStreamPart<typeof TOOLS>, TextStreamPart<typeof TOOLS>>({
      transform(part, controller) {
        if (part.type !== 'custom') controller.enqueue(part);
      },
    }),
  );
  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream, tools: TOOLS, onError: describeError }).pipeThrough(endAsCutOff()),
    consumeSseStream: recording ? ({ stream: copy }) => after(recording.store(copy)) : undefined,
  });
}
