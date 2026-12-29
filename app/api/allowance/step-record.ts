export interface TokenCounts {
  input: number;
  cacheRead: number;
  cacheWrite5m: number;
  cacheWrite1h: number;
  output: number;
}

export interface StepRecord {
  step: number;
  kind: 'model' | 'summary' | 'search';
  attempt: number;
  provider: string;
  model: string | null;
  tokens: TokenCounts;
  cost: bigint;
  priceDate: string;
  outcome: 'finished' | 'stopped' | 'failed';
  startedAt: Date;
}
