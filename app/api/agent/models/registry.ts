import type { AnthropicLanguageModelOptions } from '@ai-sdk/anthropic';
import type { SystemModelMessage } from 'ai';
import { COMPACTION_PROMPT } from '@thinkix/ai/prompts';
import type { PriceList } from './prices';

type ProviderOptions = NonNullable<SystemModelMessage['providerOptions']>;

export interface AgentModel {
  id: string;
  name: string;
  provider: 'anthropic';
  prices: PriceList[];
  options: ProviderOptions;
  instructionOptions: ProviderOptions;
  summariseAtTokens: number;
  maxOutputTokens: number;
  typicalMessageCost: bigint;
  plans: ('guest' | 'free' | 'pro')[];
}

const MAX_CONTEXT_TOKENS = 318_000;
const COMPACT_AT_TOKENS = MAX_CONTEXT_TOKENS * 0.85;

export const MODEL: AgentModel = {
  id: 'claude-haiku-5-5',
  name: 'Haiku 5.5',
  provider: 'anthropic',
  prices: [
    {
      startsOn: '2026-12-29',
      nanoDollarsPerThousand: {
        input: 100_000n,
        cacheRead: 10_000n,
        cacheWrite5m: 125_000n,
        cacheWrite1h: 200_000n,
        output: 500_000n,
      },
      longPromptOver: 100_000,
      longPromptTimes: 5n,
    },
  ],
  options: {
    anthropic: {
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
    } satisfies AnthropicLanguageModelOptions,
  },
  instructionOptions: { anthropic: { cacheControl: { type: 'ephemeral', ttl: '1h' } } },
  summariseAtTokens: COMPACT_AT_TOKENS,
  maxOutputTokens: 32_000,
  typicalMessageCost: 3_700_000n,
  plans: ['guest', 'free', 'pro'],
};
