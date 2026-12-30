import { findPrice, NO_TOKENS, priceTokens } from './prices';
import type { AgentModel } from './registry';
import { estimatePrompt } from './usage';

export function sizeRequest(model: AgentModel, bodyBytes: number, images: string[]) {
  const prices = findPrice(model.prices, new Date());
  const input = Math.min(estimatePrompt(bodyBytes, images), model.summariseAtTokens);
  return {
    isLongChat: input > prices.longPromptOver,
    mostItCanCost: priceTokens(prices, [{ ...NO_TOKENS, input, output: model.maxOutputTokens }]),
  };
}
