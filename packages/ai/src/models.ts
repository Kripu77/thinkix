export const MAX_SELECTION_LENGTH = 12_000;

export interface AssistantUsage {
  plan: 'guest' | 'free' | 'pro';
  usedShare: number;
  messagesLeft: number;
  isLongChat?: boolean;
  resetsAt?: number;
}

export const USAGE_HEADER = 'X-Assistant-Usage';
