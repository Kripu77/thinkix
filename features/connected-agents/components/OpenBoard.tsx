'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { readSyncAccount, useBoardStore } from '@thinkix/storage';
import { Button } from '@thinkix/ui';
import { Note, PageCard } from '@thinkix/ui/components/ui/page-card';
import { useSession } from '@/features/account';
import { signIn } from '@/features/account/account-store';
import { SignInOptions } from '@/features/account/components/SignInOptions';
import { bringCloudBoard } from '@/features/sync/sync-boards';
import { findMadeBoard } from '../agents-store';

const SYNC_IS_OFF = 'It is one of your private boards. Turn on sync in this browser, then open this page again.';

async function openMadeBoard(accountId: string, id: string): Promise<void> {
  const { roomId, name } = await findMadeBoard(id);
  const { openRoomBoard, switchBoard } = useBoardStore.getState();
  if (roomId) {
    await openRoomBoard(roomId, name);
    return location.replace(`/?room=${roomId}`);
  }
  if (!(await switchBoard(id))) {
    if ((await readSyncAccount()) !== accountId) throw new Error(SYNC_IS_OFF);
    await bringCloudBoard(accountId, id).catch((error: unknown) => {
      console.error('A board did not open:', error);
      throw new Error('Something went wrong. Try again in a minute.');
    });
  }
  location.replace('/');
}

export function OpenBoard({ id }: { id: string }) {
  const session = useSession();
  const { status } = session;
  const accountId = session.status === 'signed-in' ? session.id : undefined;
  const [problem, setProblem] = useState<string>();

  useEffect(() => {
    if (accountId) openMadeBoard(accountId, id).catch((error: Error) => setProblem(error.message));
  }, [accountId, id]);

  if (problem) {
    return (
      <PageCard title="This board did not open">
        <Note>{problem}</Note>
        {problem === SYNC_IS_OFF && (
          <Button asChild size="lg">
            <Link href="/plan">Turn on sync</Link>
          </Button>
        )}
      </PageCard>
    );
  }
  if (status !== 'guest') return <PageCard title="Opening your board"><Note>This takes a moment…</Note></PageCard>;
  return (
    <PageCard title="Sign in to open this board">
      <Note>Use the account your agent is connected to.</Note>
      <SignInOptions onSignIn={signIn} />
    </PageCard>
  );
}
