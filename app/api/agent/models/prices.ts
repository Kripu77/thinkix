export interface TokenCounts {
  input: number;
  cacheRead: number;
  cacheWrite5m: number;
  cacheWrite1h: number;
  output: number;
}

export interface PriceList {
  startsOn: string;
  nanoDollarsPerThousand: Record<keyof TokenCounts, bigint>;
  longPromptOver: number;
  longPromptTimes: bigint;
}

export const NO_TOKENS: TokenCounts = { input: 0, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0, output: 0 };

const TOKEN_KINDS = Object.keys(NO_TOKENS) as (keyof TokenCounts)[];

export const SEARCH = {
  provider: 'exa',
  prices: [{ startsOn: '2026-12-29', nanoDollars: 7_000_000n }],
};

export const toUtcDay = (date: Date) => date.toISOString().slice(0, 10);

export function findPrice<Price extends { startsOn: string }>(prices: readonly Price[], date: Date): Price {
  const day = toUtcDay(date);
  const started = prices.filter(({ startsOn }) => startsOn <= day);
  if (started.length === 0) throw new Error(`There is no price for ${day}`);
  return started.reduce((latest, price) => (price.startsOn > latest.startsOn ? price : latest));
}

export const countPrompt = ({ input, cacheRead, cacheWrite5m, cacheWrite1h }: TokenCounts) =>
  input + cacheRead + cacheWrite5m + cacheWrite1h;

export function addTokens(entries: TokenCounts[]): TokenCounts {
  const total = (kind: keyof TokenCounts) => entries.reduce((sum, tokens) => sum + tokens[kind], 0);
  return {
    input: total('input'),
    cacheRead: total('cacheRead'),
    cacheWrite5m: total('cacheWrite5m'),
    cacheWrite1h: total('cacheWrite1h'),
    output: total('output'),
  };
}

export const addAmounts = (amounts: bigint[]) => amounts.reduce((total, amount) => total + amount, 0n);

export function priceTokens(prices: PriceList, entries: TokenCounts[]): bigint {
  const thousandths = entries.flatMap((tokens) => {
    const times = countPrompt(tokens) > prices.longPromptOver ? prices.longPromptTimes : 1n;
    return TOKEN_KINDS.map((kind) => BigInt(tokens[kind]) * prices.nanoDollarsPerThousand[kind] * times);
  });
  return (addAmounts(thousandths) + 999n) / 1000n;
}
