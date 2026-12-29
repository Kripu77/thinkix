import type { AssistantUsage } from '@thinkix/ai';
import { WarningIcon } from '@phosphor-icons/react';

const LOW_AT = 0.85;
const VERY_LOW_AT = 0.95;

const toPercent = (share: number) => `${Math.round(share * 100)}%`;

export const formatResetTime = ({ resetsAt }: AssistantUsage) =>
  new Date(resetsAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

function describeRemaining({ remaining }: AssistantUsage) {
  if (remaining === 0) return 'No requests left today.';
  return remaining === 1 ? '1 request left today.' : `${remaining} requests left today.`;
}

function announce(usage: AssistantUsage, usedShare: number) {
  if (usage.remaining === 0) return `No requests left today. They come back at ${formatResetTime(usage)}.`;
  if (usedShare >= VERY_LOW_AT) return `You have used ${toPercent(VERY_LOW_AT)} of today’s requests.`;
  if (usedShare >= LOW_AT) return `You have used ${toPercent(LOW_AT)} of today’s requests.`;
  return '';
}

export function UsageNotice({ usage }: { usage: AssistantUsage }) {
  const usedShare = (usage.limit - usage.remaining) / usage.limit;
  const text = `${describeRemaining(usage)} Resets at ${formatResetTime(usage)}.`;

  return (
    <>
      {/* The visible line changes with every message. This one changes only at each step, so it is read out once. */}
      <p className="sr-only" role="status">
        {announce(usage, usedShare)}
      </p>
      {usedShare >= VERY_LOW_AT && (
        <p className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-xs font-medium" data-testid="usage-notice">
          <WarningIcon className="size-4 shrink-0 text-warning" weight="fill" />
          {text}
        </p>
      )}
      {usedShare >= LOW_AT && usedShare < VERY_LOW_AT && (
        <p className="px-3 text-xs text-muted-foreground" data-testid="usage-notice">
          {text}
        </p>
      )}
    </>
  );
}
