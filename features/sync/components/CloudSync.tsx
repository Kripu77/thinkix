'use client';

import { useEffect } from 'react';
import { stopSyncing, useBoardStore, watchBoardNames } from '@thinkix/storage';
import { confirmSession, useSession, type Session } from '@/features/account/account-store';
import { syncBoards } from '../sync-boards';
import { useSyncStore } from '../sync-store';
import { useSyncing } from '../use-syncing';
import { SignOutDialog } from './SignOutDialog';
import { SyncOffer } from './SyncOffer';

const SEND_DELAY = 3_000;
const LIMIT_RESET = 61_000;

const isSomeoneElse = (session: Session, accountId: string) =>
  session.status === 'guest' || (session.status === 'signed-in' && session.id !== accountId);

// This tab may not know yet that they signed in from another one.
async function stopUnlessOwnerIsBack(accountId: string): Promise<void> {
  const session = await confirmSession();
  if (session && isSomeoneElse(session, accountId)) await stopSyncing();
}

function keepBoardListFresh(): () => void {
  return watchBoardNames((names) => {
    const { boards, refreshBoards } = useBoardStore.getState();
    const isFresh = boards.length === names.size && boards.every(({ id, name }) => names.get(id) === name);
    if (!isFresh) void refreshBoards();
  });
}

function startSending(): () => void {
  const stopping = new AbortController();
  const { signal } = stopping;
  const timers: ReturnType<typeof setTimeout>[] = [];
  const clearTimer = () => timers.splice(0).forEach((timer) => clearTimeout(timer));
  const setTimer = (run: () => void, delay: number) => {
    clearTimer();
    timers.push(setTimeout(run, delay));
  };
  const sync = async (pass: Parameters<typeof syncBoards>[0]) => {
    clearTimer();
    const { hasSentTooMany } = await syncBoards(pass);
    if (hasSentTooMany && !signal.aborted) setTimer(() => void sync({ isFull: true, isRetry: true }), LIMIT_RESET);
  };
  const send = () => void sync({ isFull: false });
  const syncAll = () => void sync({ isFull: true });
  const isHidden = () => document.visibilityState === 'hidden';

  const stopWatching = useBoardStore.subscribe(({ boards }, before) => {
    if (boards === before.boards) return;
    if (isHidden()) send();
    else setTimer(send, SEND_DELAY);
  });
  const handleVisibility = () => (isHidden() ? send() : syncAll());
  document.addEventListener('visibilitychange', handleVisibility, { signal });
  window.addEventListener('online', syncAll, { signal });
  syncAll();

  return () => {
    stopping.abort();
    clearTimer();
    stopWatching();
  };
}

export function CloudSync() {
  const session = useSession();
  const { isOn, isPro, local } = useSyncing();
  const boardId = useBoardStore((state) => state.currentBoard?.id);
  const isLoading = useBoardStore((state) => state.isLoading);
  const syncAccount = local?.accountId;
  const hasOwnerLeft = syncAccount !== undefined && isSomeoneElse(session, syncAccount);

  useEffect(() => {
    if (hasOwnerLeft) void stopUnlessOwnerIsBack(syncAccount);
  }, [hasOwnerLeft, syncAccount]);

  useEffect(() => (isOn && !isLoading ? keepBoardListFresh() : undefined), [isLoading, isOn]);

  useEffect(() => useSyncStore.setState({ isOn }), [isOn]);

  useEffect(() => (isOn ? startSending() : undefined), [isOn, isPro, boardId]);

  return (
    <>
      <SyncOffer />
      <SignOutDialog />
    </>
  );
}
