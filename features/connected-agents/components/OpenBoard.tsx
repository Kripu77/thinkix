'use client';

import { useEffect, useState } from 'react';
import { useBoardStore } from '@thinkix/storage';
import { Button } from '@thinkix/ui';
import { Note, PageCard } from '@thinkix/ui/components/ui/page-card';
import { useAccountStore, useSession } from '@/features/account';
import { findMadeBoard } from '../agents-store';

async function openMadeBoard(id: string): Promise<void> {
  const { roomId, name } = await findMadeBoard(id);
  await useBoardStore.getState().openRoomBoard(roomId, name);
  location.replace(`/?room=${roomId}`);
}

export function OpenBoard({ id }: { id: string }) {
  const { status } = useSession();
  const openSignIn = useAccountStore((state) => state.openSignIn);
  const [problem, setProblem] = useState<string>();

  useEffect(() => {
    if (status === 'signed-in') openMadeBoard(id).catch((error: Error) => setProblem(error.message));
  }, [id, status]);

  if (problem) return <PageCard title="This board did not open"><Note>{problem}</Note></PageCard>;
  if (status !== 'guest') return <PageCard title="Opening your board"><Note>This takes a moment…</Note></PageCard>;
  return (
    <PageCard title="Sign in to open this board">
      <Note>Use the account your agent is connected to.</Note>
      <Button onClick={openSignIn} size="lg">
        Sign in
      </Button>
    </PageCard>
  );
}
