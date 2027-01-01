import type { LanguageModelMiddleware } from 'ai';
import { addTokens, findPrice, NO_TOKENS, priceTokens, SEARCH, type TokenCounts } from './prices';
import type { AgentModel } from './registry';
import { countBytes, estimatePrompt, estimateTokens, estimateUsage, readClaudeUsage, type CallUsage } from './usage';

export interface StepRecord {
  step: number;
  kind: CallUsage['kind'] | 'search';
  attempt: number;
  provider: string;
  model: string | null;
  tokens: TokenCounts;
  cost: bigint;
  priceDate: string;
  outcome: 'finished' | 'stopped' | 'failed';
  startedAt: Date;
}

export type OnStep = (records: StepRecord[]) => Promise<void>;

type WrapStream = NonNullable<LanguageModelMiddleware['wrapStream']>;
type StreamPart = Awaited<ReturnType<WrapStream>>['stream'] extends ReadableStream<infer Part> ? Part : never;

const REFUSED: CallUsage[] = [{ kind: 'model', tokens: NO_TOKENS }];

type Message = Parameters<WrapStream>[0]['params']['prompt'][number];

function listContent(message: Message) {
  if (message.role === 'user') return message.content;
  if (message.role !== 'tool') return [];
  return message.content.flatMap((part) =>
    part.type === 'tool-result' && part.output.type === 'content' ? part.output.value : [],
  );
}

const findImages = (prompt: Message[]) =>
  prompt
    .flatMap<ReturnType<typeof listContent>[number]>(listContent)
    .flatMap((part) =>
      part.type === 'file' && part.mediaType.startsWith('image') && part.data.type === 'data' ? part.data.data : [],
    );

export function createMeter(model: AgentModel, onStep: OnStep) {
  const steps: ('model' | 'search')[] = [];
  const modelCalls: number[] = [];
  const finishedSteps = new Set<number>();

  const startCall = () => {
    const last = modelCalls.at(-1);
    const step = last === undefined || finishedSteps.has(last) ? steps.push('model') : last;
    modelCalls.push(step);
    return { step, attempt: modelCalls.filter((made) => made === step).length };
  };

  const wrapStream: WrapStream = async ({ doStream, params }) => {
    params.abortSignal?.throwIfAborted();
    const startedAt = new Date();
    const prices = findPrice(model.prices, startedAt);
    const call = { ...startCall(), provider: model.provider, model: model.id, startedAt };

    const starts: (TokenCounts | undefined)[] = [];
    const outputSizes: number[] = [];
    const outcomes: StepRecord['outcome'][] = [];

    const estimate = () => {
      const prompt = estimatePrompt(countBytes([params.prompt, params.tools]), findImages(params.prompt));
      const outputBytes = outputSizes.reduce((total, size) => total + size, 0);
      return estimateUsage(starts.at(-1), Math.min(prompt, model.summariseAtTokens), estimateTokens(outputBytes));
    };

    const report = async (outcome: StepRecord['outcome'], usage?: CallUsage[]) => {
      if (outcomes.push(outcome) > 1) return;
      if (outcome === 'finished') finishedSteps.add(call.step);
      const calls = usage ?? estimate();
      const records = (['summary', 'model'] as const).flatMap((kind): StepRecord[] => {
        const entries = calls.filter((entry) => entry.kind === kind).map(({ tokens }) => tokens);
        if (entries.length === 0) return [];
        const cost = priceTokens(prices, entries);
        return [{ ...call, kind, tokens: addTokens(entries), cost, priceDate: prices.startsOn, outcome }];
      });
      await onStep(records);
    };
    const reportBreak = () => report(params.abortSignal?.aborted ? 'stopped' : 'failed');

    const watch = async (part: StreamPart) => {
      switch (part.type) {
        case 'custom':
          if (part.kind === 'anthropic.message_start') {
            starts.push(readClaudeUsage(part.providerMetadata?.anthropic?.usage)?.[0].tokens);
          }
          break;
        case 'text-delta':
        case 'reasoning-delta':
        case 'tool-input-delta':
          outputSizes.push(Buffer.byteLength(part.delta));
          break;
        case 'finish': {
          const usage = part.finishReason.unified === 'interrupted' ? undefined : readClaudeUsage(part.usage.raw);
          await report(part.finishReason.unified === 'interrupted' ? 'failed' : 'finished', usage);
        }
      }
    };

    const result = await Promise.resolve(doStream()).catch(async (error) => {
      if (params.abortSignal?.aborted) await report('stopped');
      else await report('failed', REFUSED);
      throw error;
    });
    const reader = result.stream.getReader();

    const stream = new ReadableStream<StreamPart>({
      async pull(controller) {
        const next = await reader.read().catch(async (error) => {
          await reportBreak();
          throw error;
        });
        if (next.done) {
          await reportBreak();
          return controller.close();
        }
        await watch(next.value);
        controller.enqueue(next.value);
      },
      async cancel(reason) {
        await Promise.all([reportBreak(), reader.cancel(reason)]);
      },
    });
    return { ...result, stream };
  };

  const search = async <Output extends { error?: string }>(run: () => Promise<Output>): Promise<Output> => {
    const startedAt = new Date();
    const price = findPrice(SEARCH.prices, startedAt);
    const step = steps.push('search');
    const output = await run();
    await onStep([
      {
        step,
        kind: 'search',
        attempt: 1,
        provider: SEARCH.provider,
        model: null,
        tokens: NO_TOKENS,
        cost: output.error ? 0n : price.nanoDollars,
        priceDate: price.startsOn,
        outcome: output.error ? 'failed' : 'finished',
        startedAt,
      },
    ]);
    return output;
  };

  const middleware: LanguageModelMiddleware = { specificationVersion: 'v4', wrapStream };
  return { middleware, search };
}
