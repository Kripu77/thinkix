export const MAX_SELECTION_LENGTH = 12_000;

/** The only model the app may use, because larger ones cost far more to run. */
export const MODEL = { id: 'claude-haiku-5-5', name: 'Haiku 5.5' } as const;

/** How much of today's allowance a person has left, as the server counts it. */
export interface AssistantUsage {
  remaining: number;
  limit: number;
  /** Unix time in milliseconds. */
  resetsAt: number;
}

/** Every reply carries the usage in this header, as JSON. */
export const USAGE_HEADER = 'X-Assistant-Usage';
