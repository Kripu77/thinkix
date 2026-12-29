export const MAX_SELECTION_LENGTH = 12_000;

// Larger models cost far more to run.
export const MODEL = { id: 'claude-haiku-5-5', name: 'Haiku 5.5' } as const;

export interface AssistantUsage {
  remaining: number;
  limit: number;
  resetsAt: number;
}

export const USAGE_HEADER = 'X-Assistant-Usage';
