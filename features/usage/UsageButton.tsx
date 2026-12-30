import Link from 'next/link';
import type { AssistantUsage } from '@thinkix/ai';
import { Button, Popover, PopoverContent, PopoverTrigger, cn } from '@thinkix/ui';
import { describeUsage, formatResetDate, getUsedPercent, isLow } from './describe-usage';
import { UsageMeter } from './UsageMeter';

const RING = { cx: 10, cy: 10, r: 7.5, fill: 'none', strokeWidth: 2.5, pathLength: 100 };

function UsageRing({ usage }: { usage: AssistantUsage }) {
  return (
    <svg aria-hidden className="size-5 -rotate-90" viewBox="0 0 20 20">
      <circle {...RING} className="stroke-input" />
      <circle
        {...RING}
        className={cn('transition-[stroke-dasharray] duration-200', isLow(usage) ? 'stroke-warning' : 'stroke-spark')}
        strokeDasharray={`${getUsedPercent(usage)} 100`}
      />
    </svg>
  );
}

export function UsageButton({ usage }: { usage: AssistantUsage }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          aria-label={`Usage, ${getUsedPercent(usage)}% used`}
          data-testid="usage-button"
          size="icon"
          type="button"
          variant="ghost"
        >
          <UsageRing usage={usage} />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label="Usage this month"
        className="flex w-64 flex-col gap-2 p-3 text-xs text-muted-foreground tabular-nums"
        side="top"
      >
        <p className="text-sm font-medium text-foreground" data-testid="usage-meter">
          {describeUsage(usage)}
        </p>
        <UsageMeter usage={usage} />
        <p className="flex justify-between gap-3">
          {usage.resetsAt ? `Resets on ${formatResetDate(usage.resetsAt)}` : 'Starts with your first message'}
          <Link className="font-medium text-foreground hover:underline" href={`/plan${location.search}`} prefetch={false}>
            Details
          </Link>
        </p>
      </PopoverContent>
    </Popover>
  );
}
