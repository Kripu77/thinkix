'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { DownloadSimpleIcon, MonitorIcon } from '@phosphor-icons/react';
import { Button } from '@thinkix/ui/components/ui/button';
import { readAgentConfig, useAgentStore } from '@/features/agent/agent-store';
import { describeMessagesLeft, formatResetDate, getUsedPercent, isUsedUp } from './describe-usage';
import { SupportButton } from './SupportButton';
import { UsageMeter } from './UsageMeter';

function explainNoUsage(isConfigured: boolean, hasRead: boolean): string {
  if (!isConfigured) return 'The assistant is off on this site, so there is no usage to show.';
  if (hasRead) return 'Your usage is not available right now. Reload the page to try again.';
  return 'Checking your usage';
}

function MonthlyUsage() {
  const { isConfigured, usage } = useAgentStore();
  const [hasRead, setHasRead] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void readAgentConfig(controller.signal).then(() => {
      if (!controller.signal.aborted) setHasRead(true);
    });
    return () => controller.abort();
  }, []);

  if (!usage) return <p className="text-muted-foreground">{explainNoUsage(isConfigured, hasRead)}</p>;

  return (
    <>
      <p className="flex flex-wrap items-baseline gap-x-2.5">
        <b className="text-5xl font-semibold tracking-tight tabular-nums">{getUsedPercent(usage)}%</b>
        of your monthly limit used
      </p>
      <UsageMeter usage={usage} />
      <p className="text-sm text-muted-foreground">
        {!isUsedUp(usage) && `Enough for ${describeMessagesLeft(usage)}. `}
        {usage.resetsAt
          ? `Resets on ${formatResetDate(usage.resetsAt)}.`
          : 'Your month starts with your first message.'}
      </p>
    </>
  );
}

function BoardCopy() {
  const [isSaving, setIsSaving] = useState(false);
  const [result, setResult] = useState('');

  const downloadCopy = async () => {
    setIsSaving(true);
    setResult('');
    try {
      const [{ loadBoards }, { downloadBoards }] = await Promise.all([
        import('@thinkix/storage'),
        import('@thinkix/file-utils'),
      ]);
      const boards = await loadBoards();
      if (boards.length > 0) await downloadBoards(boards);
      else setResult('There are no boards in this browser yet.');
    } catch (error) {
      console.error('Failed to copy the boards:', error);
      setResult('Your browser could not make the copy. Try again, or save each board from its menu.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="flex flex-wrap items-center gap-x-3 gap-y-4 rounded-xl bg-muted p-4">
      <MonitorIcon className="size-5 shrink-0 self-start text-spark" />
      <div className="flex-1 basis-56">
        <h2 className="font-semibold">Your boards are only in this browser</h2>
        <p className="text-sm text-muted-foreground">
          Clearing its data deletes them. Download a copy of anything that matters.
        </p>
      </div>
      <Button disabled={isSaving} onClick={downloadCopy} size="lg" variant="outline">
        <DownloadSimpleIcon />
        Download a copy
      </Button>
      <p className="basis-full text-sm empty:hidden" role="status">
        {result}
      </p>
    </section>
  );
}

export function PlanPage({ account, badge }: { account?: ReactNode; badge?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-8">
      <h1 className="text-2xl font-semibold tracking-tight">Plan and usage</h1>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4">
        <div>
          <h2 className="flex items-center gap-2 font-semibold">
            Free
            {badge}
          </h2>
          <p className="text-sm text-muted-foreground">Everything is free while we build.</p>
        </div>
        <SupportButton />
      </section>
      <section aria-label="Usage this month" className="flex min-h-30 flex-col sm:min-h-24 gap-2.5">
        <MonthlyUsage />
      </section>
      <BoardCopy />
      <div className="flex flex-wrap gap-2">{account}</div>
    </div>
  );
}
