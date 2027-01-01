import type { AssistantUsage } from '@thinkix/ai';
import { SignInIcon, WarningIcon } from '@phosphor-icons/react';
import { Button } from '@thinkix/ui';
import {
  formatResetDate,
  getUsedPercent,
  isLow,
  isUsedUp,
  SupportButton,
  WAITS_FOR_PAYMENT,
} from '@/features/usage';

const VERY_LOW_AT = 0.95;
const USED_UP = 'You’ve reached your usage limit';

function describeReset({ plan, resetsAt }: AssistantUsage): string {
  if (resetsAt) return `It resets on ${formatResetDate(resetsAt)}.`;
  return plan === 'pro' ? WAITS_FOR_PAYMENT : '';
}

function announce(usage: AssistantUsage) {
  if (isUsedUp(usage)) return `${USED_UP}. ${describeReset(usage)}`;
  if (usage.usedShare >= VERY_LOW_AT) return 'You have used 95% of your usage limit.';
  if (isLow(usage)) return 'You have used 85% of your usage limit.';
  return '';
}

interface UsageNoticeProps {
  usage: AssistantUsage;
  onSignIn?: () => void;
  onUpgrade?: () => void;
}

function UsedUpCard({ usage, onSignIn, onUpgrade }: UsageNoticeProps) {
  const canUpgrade = onUpgrade && usage.plan !== 'pro';
  return (
    <section className="rounded-lg bg-muted p-4 text-sm" data-testid="usage-notice">
      <h3 className="font-semibold">{USED_UP}</h3>
      <p className="text-muted-foreground">
        {describeReset(usage)} Drawing, sharing and exporting still work.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {canUpgrade && <Button onClick={onUpgrade}>Get Pro for A$8 a month</Button>}
        {onSignIn && (
          <Button onClick={onSignIn} variant={canUpgrade ? 'outline' : 'default'}>
            <SignInIcon />
            Sign in
          </Button>
        )}
        {!canUpgrade && <SupportButton />}
      </div>
    </section>
  );
}

function LowNotice({ usage, onUpgrade }: UsageNoticeProps) {
  const text = (
    <span>
      You have used {getUsedPercent(usage)}% of your usage limit. {describeReset(usage)}{' '}
      {onUpgrade && usage.plan !== 'pro' && (
        <Button className="h-auto p-0 text-xs underline" onClick={onUpgrade} variant="link">
          Get Pro
        </Button>
      )}
    </span>
  );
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

export function UsageNotice({ usage, onSignIn, onUpgrade }: UsageNoticeProps) {
  return (
    <>
      <p className="sr-only" role="status">
        {announce(usage)}
      </p>
      {isUsedUp(usage) && <UsedUpCard onSignIn={onSignIn} onUpgrade={onUpgrade} usage={usage} />}
      {!isUsedUp(usage) && isLow(usage) && <LowNotice onUpgrade={onUpgrade} usage={usage} />}
    </>
  );
}
