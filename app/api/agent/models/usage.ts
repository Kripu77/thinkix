import { z } from 'zod';
import { countPrompt, NO_TOKENS, type TokenCounts } from './prices';

const tokenCount = z.number().int().nonnegative();
const count = tokenCount.nullish().transform((value) => value ?? 0);

const callSchema = z
  .object({
    input_tokens: tokenCount,
    output_tokens: count,
    cache_read_input_tokens: count,
    cache_creation_input_tokens: count,
    cache_creation: z.object({ ephemeral_1h_input_tokens: count }).nullish().catch(null),
  })
  .transform((call): TokenCounts => {
    const cacheWrite1h = call.cache_creation?.ephemeral_1h_input_tokens ?? 0;
    return {
      input: call.input_tokens,
      cacheRead: call.cache_read_input_tokens,
      cacheWrite5m: Math.max(0, call.cache_creation_input_tokens - cacheWrite1h),
      cacheWrite1h,
      output: call.output_tokens,
    };
  });

const iterationsSchema = z.object({
  iterations: z.array(z.object({ type: z.string() }).loose()).nonempty(),
});

export interface CallUsage {
  kind: 'model' | 'summary';
  tokens: TokenCounts;
}

export function readClaudeUsage(raw: unknown): CallUsage[] | undefined {
  const parsed = iterationsSchema.safeParse(raw);
  const calls = parsed.success ? parsed.data.iterations : [{ type: 'message', ...Object(raw) }];
  const usage = z.array(callSchema).safeParse(calls);
  if (!usage.success) return undefined;
  return usage.data.map((tokens, index) => ({
    kind: calls[index].type === 'compaction' ? 'summary' : 'model',
    tokens,
  }));
}

const BYTES_PER_TOKEN = 3;

// Claude counts 4,784 at most. The rest covers the dearer cache write.
const TOKENS_PER_IMAGE = 6_000;

export const countBytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value));

export const estimateTokens = (bytes: number) => Math.ceil(bytes / BYTES_PER_TOKEN);

export function estimatePrompt(bytes: number, images: unknown[]): number {
  const imageBytes = images.reduce<number>((total, image) => total + countBytes(image), 0);
  return estimateTokens(bytes - imageBytes) + images.length * TOKENS_PER_IMAGE;
}

export function estimateUsage(reported: TokenCounts | undefined, prompt: number, output: number): CallUsage[] {
  const known = reported && countPrompt(reported) > 0 ? reported : { ...NO_TOKENS, input: prompt };
  return [{ kind: 'model', tokens: { ...known, output: Math.max(known.output, output) } }];
}
