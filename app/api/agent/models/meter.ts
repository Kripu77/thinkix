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

const findImages = (prompt: Parameters<WrapStream>[0]['params']['prompt']) =>
  prompt
    .flatMap((message) => (message.role === 'tool' ? message.content : []))
    .flatMap((part) => (part.type === 'tool-result' && part.output.type === 'content' ? part.output.value : []))
    .flatMap((item) => (item.type === 'file' && item.data.type === 'data' ? item.data.data : []));

export function createMeter(model: AgentModel, onStep: OnStep) {
  let lastStep = 0;
  let modelStep = 0;
  let attempt = 0;
  let isStepOver = true;

  const wrapStream: WrapStream = async ({ doStream, params }) => {
    params.abortSignal?.throwIfAborted();
    const startedAt = new Date();
    const prices = findPrice(model.prices, startedAt);
    if (isStepOver) {
      modelStep = ++lastStep;
      attempt = 0;
      isStepOver = false;
    }
    attempt++;
    const call = { step: modelStep, attempt, provider: model.provider, model: model.id, startedAt };

    let started: TokenCounts | undefined;
    let outputBytes = 0;
    let isReported = false;

    const estimate = () => {
      const prompt = estimatePrompt(countBytes([params.prompt, params.tools]), findImages(params.prompt));
      return estimateUsage(started, Math.min(prompt, model.summariseAtTokens), estimateTokens(outputBytes));
    };

    const report = async (outcome: StepRecord['outcome'], usage?: CallUsage[]) => {
      if (isReported) return;
      isReported = true;
      isStepOver = outcome === 'finished';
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
            started = readClaudeUsage(part.providerMetadata?.anthropic?.usage)?.[0].tokens;
          }
          break;
        case 'text-delta':
        case 'reasoning-delta':
        case 'tool-input-delta':
          outputBytes += Buffer.byteLength(part.delta);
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
    const step = ++lastStep;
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
