import { findPrice, NO_TOKENS, priceTokens } from './prices';
import type { AgentModel } from './registry';
import { estimateTokens } from './usage';

const MAX_PROMPT_TOKENS = 270_000;

export function sizeRequest(model: AgentModel, bodyBytes: number) {
  const prices = findPrice(model.prices, new Date());
  const input = Math.min(estimateTokens(bodyBytes), MAX_PROMPT_TOKENS);
  return {
    isLongChat: input > prices.longPromptOver,
    mostItCanCost: priceTokens(prices, [{ ...NO_TOKENS, input, output: model.maxOutputTokens }]),
  };
}
