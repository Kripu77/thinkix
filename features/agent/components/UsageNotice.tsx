import type { AssistantUsage } from '@thinkix/ai';
import { WarningIcon } from '@phosphor-icons/react';
import { Button } from '@thinkix/ui';
import { formatResetDate, getUsedPercent, isUsedUp, SupportButton } from '@/features/usage';

const LOW_AT = 0.85;
const VERY_LOW_AT = 0.95;
const USED_UP = 'That’s all your AI for this month';

const describeReset = ({ resetsAt }: AssistantUsage) =>
  resetsAt ? `It starts again on ${formatResetDate(resetsAt)}.` : '';

function announce(usage: AssistantUsage) {
  if (isUsedUp(usage)) return `${USED_UP}. ${describeReset(usage)}`;
  if (usage.usedShare >= VERY_LOW_AT) return 'You have used 95% of this month’s AI.';
  if (usage.usedShare >= LOW_AT) return 'You have used 85% of this month’s AI.';
  return '';
}

interface UsageNoticeProps {
  usage: AssistantUsage;
  onSignIn?: () => void;
}

function UsedUpCard({ usage, onSignIn }: UsageNoticeProps) {
  return (
    <section className="rounded-lg bg-muted p-4 text-sm" data-testid="usage-notice">
      <h3 className="font-semibold">{USED_UP}</h3>
      <p className="text-muted-foreground">
        {describeReset(usage)} Drawing, sharing and exporting still work.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {onSignIn && <Button onClick={onSignIn}>Sign in</Button>}
        <SupportButton />
      </div>
    </section>
  );
}

function LowNotice({ usage }: { usage: AssistantUsage }) {
  const text = `You have used ${getUsedPercent(usage)}% of this month’s AI. ${describeReset(usage)}`;
  if (usage.usedShare < VERY_LOW_AT) {
    return (
      <p className="px-3 text-xs text-muted-foreground" data-testid="usage-notice">
        {text}
      </p>
    );
  }
  return (
    <p className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-xs font-medium" data-testid="usage-notice">
      <WarningIcon className="size-4 shrink-0 text-warning" weight="fill" />
      {text}
    </p>
  );
}

export function UsageNotice({ usage, onSignIn }: UsageNoticeProps) {
  return (
    <>
      <p className="sr-only" role="status">
        {announce(usage)}
      </p>
      {isUsedUp(usage) && <UsedUpCard onSignIn={onSignIn} usage={usage} />}
      {!isUsedUp(usage) && usage.usedShare >= LOW_AT && <LowNotice usage={usage} />}
    </>
  );
}
