import { AsyncLocalStorage } from 'node:async_hooks';
import { createAnthropic } from '@ai-sdk/anthropic';
import {
  APICallError,
  convertToModelMessages,
  createUIMessageStreamResponse,
  isFileUIPart,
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
  wrapLanguageModel,
} from 'ai';
import { after } from 'next/server';
import { z } from 'zod';
import { USAGE_HEADER, toolSchemas, type AskOutput } from '@thinkix/ai';
import { attachmentSchema, MAX_FILES, MAX_REQUEST_BYTES, pictureSchema } from '@thinkix/ai/attachments';
import { SYSTEM_PROMPT, boardContextSchema, describePerson, formatBoardContext } from '@thinkix/ai/prompts';
import { webSearch } from '@thinkix/ai/tools';
import { openRequest, type OpenRequest, type Person } from '../allowance';
import { readPerson } from '../auth/auth';
import { isDatabaseConfigured } from '../db/client';
import { hideValues } from '../db/hide-values';
import { once } from '../once';
import { hashAddress, refuseUntil } from '../rate-limit';
import { resolveVisitor } from '../visitor';
import { addAmounts, createMeter, MODEL, sizeRequest, type StepRecord } from './models';
import { recordReply } from './reply-store';
import { readStatus, toUsage } from './usage';
import { addToDailyTotals, isUsageLimitReady, refuseTooMany } from './usage-limit';

const MAX_SERVER_STEPS = 10;
const MAX_REPLY_MS = 285_000;

const toInstruction = (content: string): SystemModelMessage => ({
  role: 'system',
  content,
  providerOptions: MODEL.instructionOptions,
});

const FOR_EVERYONE = toInstruction(SYSTEM_PROMPT);

function writeInstructions(person: Person): SystemModelMessage[] {
  if (person.plan !== 'pro' || !person.name.trim()) return [FOR_EVERYONE];
  return [FOR_EVERYONE, toInstruction(describePerson(person.name))];
}

const TOOLS = {
  draw: tool({
    description: toolSchemas.draw.description,
    inputSchema: toolSchemas.draw.parameters,
    toModelOutput: ({ output }) => ({ type: 'json', value: { ...output, elementIds: undefined } }),
  }),
  run: tool({
    description: toolSchemas.run.description,
    inputSchema: toolSchemas.run.parameters,
    toModelOutput: ({ output }) => {
      if (!output?.images) return { type: 'json', value: output };
      const { images, ...result } = output;
      return {
        type: 'content',
        value: [
          { type: 'text', text: JSON.stringify(result) },
          ...images.map((data: string) => ({ type: 'file', mediaType: 'image', data: { type: 'data', data } })),
        ],
      };
    },
  }),
  web_search: tool({
    description: toolSchemas.web_search.description,
    inputSchema: toolSchemas.web_search.parameters,
  }),
  ask: tool({
    description: toolSchemas.ask.description,
    inputSchema: toolSchemas.ask.parameters,
  }),
  use_connector: tool({
    description: toolSchemas.use_connector.description,
    inputSchema: toolSchemas.use_connector.parameters,
    toModelOutput: ({ output }) => ({ type: 'text', value: output.text ?? String(output) }),
  }),
};

const requestSchema = z.object({
  messages: z.array(z.looseObject({ role: z.string() })).min(1),
  replyId: z.uuid().optional(),
});

const openedImagesSchema = z.object({
  type: z.literal('tool-run'),
  output: z.object({ images: z.array(z.string()) }),
});

const findImages = (messages: Record<string, unknown>[]) =>
  messages
    .flatMap(({ parts }) => (Array.isArray(parts) ? parts : []))
    .flatMap((part) => openedImagesSchema.safeParse(part).data?.output.images ?? pictureSchema.safeParse(part).data?.url ?? []);

const PART_TYPES = new Set(['text', 'reasoning', 'step-start', 'data-context']);
const TOOL_STATES = new Set(['input-streaming', 'input-available', 'output-available', 'output-error']);

const isWrittenHere = (part: UIMessage['parts'][number]) =>
  isStaticToolUIPart(part) ? TOOL_STATES.has(part.state) && !part.approval : PART_TYPES.has(part.type);

const isAttachment = (part: UIMessage['parts'][number]) => attachmentSchema.safeParse(part).success;

function isAllowed({ role, parts }: UIMessage): boolean {
  if (role === 'system' || parts.filter(isFileUIPart).length > MAX_FILES) return false;
  return parts.every((part) => isWrittenHere(part) || (role === 'user' && isAttachment(part)));
}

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
  const model = { name: MODEL.name };
  if (!visitor || !readApiKey() || !isUsageLimitReady()) return Response.json({ isConfigured: false, model });

  const response = Response.json({ isConfigured: true, model, ...(await readStatus(request, visitor.id)) });
  response.headers.append('Set-Cookie', visitor.setCookie);
  return response;
}

export async function POST(request: Request) {
  const visitor = resolveVisitor(request);
  if (!visitor) return refuse(503, 'Set VISITOR_SECRET on the server to use the assistant.');

  const response = await answer(request, visitor.id).catch((error) => {
    console.error('[agent]', hideValues(error));
    return refuse(503, 'The assistant is not available right now. Try again in a minute.');
  });
  response.headers.append('Set-Cookie', visitor.setCookie);
  return response;
}

async function answer(request: Request, visitorId: string): Promise<Response> {
  const apiKey = readApiKey();
  if (!apiKey) return refuse(503, 'Set ANTHROPIC_API_KEY on the server to use the assistant.');
  if (!isUsageLimitReady()) return refuse(503, 'The assistant is not set up on this site yet.');

  const body = await request.text();
  const bodyBytes = Buffer.byteLength(body);
  if (bodyBytes > MAX_REQUEST_BYTES) {
    return refuse(413, 'This conversation is too long. Start a new chat.');
  }

  const parsed = requestSchema.safeParse(parseJson(body));
  if (!parsed.success) return refuse(400, 'The request is not valid.');

  const address = hashAddress(request);
  const person = await readPerson(request, visitorId);
  const isGuest = person.plan === 'guest';
  const refusal = await refuseTooMany(address, visitorId, isGuest);
  if (refusal) return refusal;

  const { isLongChat, mostItCanCost } = sizeRequest(MODEL, bodyBytes, findImages(parsed.data.messages));
  const opened = isDatabaseConfigured() ? await openRequest(person, mostItCanCost) : undefined;
  const respond = (response: Response) => {
    if (opened) response.headers.set(USAGE_HEADER, JSON.stringify(toUsage(opened.allowance, isLongChat)));
    return response;
  };
  if (opened && opened.status !== 'open') {
    return respond(
      opened.status === 'busy'
        ? refuse(409, 'Another reply is still running. Wait for it to finish, then send this again.')
        : refuseUntil(opened.allowance.resetsAt, 'That was not sent, because you’ve reached your usage limit.'),
    );
  }

  const charge = createCharge(opened?.request, isGuest ? address : undefined, parsed.data.replyId);
  const reply = { ...parsed.data, apiKey, connection: request.signal, visitorId, person, charge };
  const response = await streamReply(reply).catch(async (error) => {
    await charge.close();
    throw error;
  });
  if (!response.ok) await charge.close();
  return respond(response);
}

function createCharge(request: OpenRequest | undefined, guestAddress?: string, replyId?: string) {
  const costs: bigint[] = [];
  const running: Promise<unknown>[] = [];
  const { promise: closed, resolve: markClosed } = Promise.withResolvers<void>();
  const logFailure = (error: unknown) => console.error('[agent] usage', hideValues(error));

  const track = <Result,>(work: Promise<Result>) => {
    running.push(work.catch(() => undefined));
    return work;
  };
  const release = () => request?.close();

  return {
    hasReachedHold: () => request !== undefined && addAmounts(costs) >= request.hold,
    track,
    save: async (records: StepRecord[]) => {
      costs.push(...records.map(({ cost }) => cost));
      const saveRows = () => request?.save(records, replyId);
      await track(
        Promise.all([saveRows()?.catch(saveRows).catch(logFailure), addToDailyTotals(records, guestAddress)]),
      );
    },
    close: once(() => Promise.all(running).then(release).catch(release).catch(logFailure).then(markClosed)),
    closed,
  };
}

const drain = (stream: ReadableStream) => stream.pipeTo(new WritableStream()).catch(() => undefined);

const endReply = (close: () => Promise<void>) =>
  new TransformStream<UIMessageChunk, UIMessageChunk>({
    async transform(chunk, controller) {
      if (chunk.type === 'abort' || chunk.type === 'finish') await close();
      controller.enqueue(chunk.type === 'abort' ? { type: 'finish', finishReason: 'interrupted' } : chunk);
    },
    flush: close,
  });

interface ReplyRequest {
  messages: unknown[];
  replyId?: string;
  apiKey: string;
  connection: AbortSignal;
  visitorId: string;
  person: Person;
  charge: ReturnType<typeof createCharge>;
}

async function streamReply(request: ReplyRequest): Promise<Response> {
  const { apiKey, connection, visitorId, person, replyId, charge } = request;
  const validated = await safeValidateUIMessages({
    messages: request.messages,
    dataSchemas: { context: boardContextSchema },
  });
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

  const inRequest = AsyncLocalStorage.snapshot();
  const keepAlive = <Result,>(work: Promise<Result>) => {
    inRequest(() => after(work));
    return work;
  };
  const meter = createMeter(MODEL, (records) => keepAlive(charge.save(records)));
  const tools = {
    ...TOOLS,
    web_search: tool({
      ...TOOLS.web_search,
      execute: ({ query, numResults }) => keepAlive(charge.track(meter.search(() => webSearch(query, numResults)))),
    }),
  };

  const result = streamText({
    model: wrapLanguageModel({ model: createAnthropic({ apiKey })(MODEL.id), middleware: meter.middleware }),
    instructions: writeInstructions(person),
    messages,
    tools,
    maxOutputTokens: MODEL.maxOutputTokens,
    stopWhen: [isStepCount(MAX_SERVER_STEPS), charge.hasReachedHold],
    providerOptions: MODEL.options,
    abortSignal: AbortSignal.any([reply.signal, AbortSignal.timeout(MAX_REPLY_MS)]),
    onError: () => undefined,
  });

  const stream = result.stream.pipeThrough(
    new TransformStream<TextStreamPart<typeof tools>, TextStreamPart<typeof tools>>({
      transform(part, controller) {
        if (part.type !== 'custom') controller.enqueue(part);
      },
    }),
  );
  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream, tools, onError: describeError }).pipeThrough(endReply(charge.close)),
    // Reading a copy to its end closes the request even when the browser has gone.
    consumeSseStream: ({ stream: copy }) => after(Promise.all([recording ? recording.store(copy) : drain(copy), charge.closed])),
  });
}
