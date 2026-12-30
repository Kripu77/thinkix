export const MAX_SELECTION_LENGTH = 12_000;

export interface AssistantUsage {
  remaining: number;
  limit: number;
  resetsAt: number;
}

export const USAGE_HEADER = 'X-Assistant-Usage';
