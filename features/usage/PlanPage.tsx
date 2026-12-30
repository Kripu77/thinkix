'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { DownloadSimpleIcon, MonitorIcon, UserIcon } from '@phosphor-icons/react';
import { Button } from '@thinkix/ui/components/ui/button';
import { RowCard } from '@thinkix/ui/components/ui/page-card';
import { useSession } from '@/features/account/account-store';
import { readAgentConfig, useAgentStore } from '@/features/agent/agent-store';
import { useSyncStore } from '@/features/sync/sync-store';
import { describeMessagesLeft, describeReset, getUsedPercent, isUsedUp } from './describe-usage';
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
        {describeReset(usage)}
      </p>
    </>
  );
}

function BoardCopy() {
  const [isSaving, setIsSaving] = useState(false);
  const [result, setResult] = useState('');
  const isOn = useSyncStore((state) => state.isOn);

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
    <RowCard
      action={
        <Button disabled={isSaving} onClick={downloadCopy} size="lg" variant="outline">
          <DownloadSimpleIcon />
          Download a copy
        </Button>
      }
      icon={<MonitorIcon />}
      title={isOn ? 'Keep your own copy' : 'Your boards are only in this browser'}
    >
      <p>
        {isOn
          ? 'It holds every board as this browser last showed it.'
          : 'Clearing its data deletes them. Download a copy of anything that matters.'}
      </p>
      <p className="mt-1 text-foreground empty:hidden" role="status">
        {result}
      </p>
    </RowCard>
  );
}

export function PlanPage({ account, plan }: { account: ReactNode; plan: ReactNode }) {
  const { status } = useSession();
  const hasAccountActions = status === 'guest' || status === 'signed-in';
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <h1 className="mb-2 text-2xl font-semibold tracking-tight">Plan and usage</h1>
      {plan}
      <section aria-label="Usage this month" className="flex min-h-42 flex-col gap-2.5 page-card sm:min-h-36">
        <MonthlyUsage />
      </section>
      <BoardCopy />
      {hasAccountActions && (
        <RowCard icon={<UserIcon />} title="Your account">
          <div className="mt-3 flex flex-wrap gap-2 text-foreground">{account}</div>
        </RowCard>
      )}
    </div>
  );
}
