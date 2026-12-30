import type { AssistantUsage } from '@thinkix/ai';

export const isUsedUp = ({ usedShare }: AssistantUsage) => usedShare >= 1;
export const isLow = ({ usedShare }: AssistantUsage) => usedShare >= 0.85;

export function getUsedPercent(usage: AssistantUsage): number {
  return isUsedUp(usage) ? 100 : Math.min(99, Math.round(usage.usedShare * 100));
}

export function describeMessagesLeft({ messagesLeft }: AssistantUsage): string {
  const count = Math.max(1, messagesLeft);
  return `about ${count} ${count === 1 ? 'message' : 'messages'}`;
}

export function describeUsage(usage: AssistantUsage): string {
  const used = `${getUsedPercent(usage)}% used`;
  if (usage.isLongChat) return `${used}. Long chats use more. A new chat makes it last longer.`;
  return `${used} · ${describeMessagesLeft(usage)} left`;
}

export const WAITS_FOR_PAYMENT = 'Your next month starts once your payment goes through.';

export const formatResetDate = (resetsAt: number) =>
  new Date(resetsAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'long' });

export function describeReset({ plan, resetsAt }: AssistantUsage): string {
  if (resetsAt) return `Resets on ${formatResetDate(resetsAt)}.`;
  return plan === 'pro' ? WAITS_FOR_PAYMENT : 'Your month starts with your first message.';
}
