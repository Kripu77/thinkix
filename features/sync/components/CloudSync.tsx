'use client';

import { useEffect } from 'react';
import { stopSyncing, useBoardStore, watchBoardNames } from '@thinkix/storage';
import { watchUnsentCollections } from '@thinkix/storage/collections';
import { confirmSession, useSession, type Session } from '@/features/account/account-store';
import { syncBoards } from '../sync-boards';
import { useSyncStore } from '../sync-store';
import { useSyncing } from '../use-syncing';
import { SignOutDialog } from './SignOutDialog';
import { SyncOffer } from './SyncOffer';

const SEND_DELAY = 3_000;
const LIMIT_RESET = 61_000;
const AGENT_CHECK = 10_000;
const ASK_AGAIN = 1_000;

const isSomeoneElse = (session: Session, accountId: string) =>
  session.status === 'guest' || (session.status === 'signed-in' && session.id !== accountId);

// This tab may not know yet that they signed in from another one.
async function stopUnlessOwnerIsBack(accountId: string, signal: AbortSignal): Promise<void> {
  const session = await confirmSession();
  if (signal.aborted) return;
  if (session && isSomeoneElse(session, accountId)) return stopSyncing();
  if (session) return;
  await new Promise((resolve) => setTimeout(resolve, ASK_AGAIN));
  if (!signal.aborted) return stopUnlessOwnerIsBack(accountId, signal);
}

function keepBoardListFresh(): () => void {
  return watchBoardNames((names) => {
    const { boards, refreshBoards } = useBoardStore.getState();
    const isFresh = boards.length === names.size && boards.every(({ id, name }) => names.get(id) === name);
    if (!isFresh) void refreshBoards();
  });
}

function startSending(accountId: string): () => void {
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

  const sendSoon = () => (isHidden() ? send() : setTimer(send, SEND_DELAY));
  const stopWatching = useBoardStore.subscribe(({ boards }, before) => {
    if (boards !== before.boards) sendSoon();
  });
  const stopWatchingCollections = watchUnsentCollections(accountId, sendSoon);
  const handleVisibility = () => (isHidden() ? send() : syncAll());
  document.addEventListener('visibilitychange', handleVisibility, { signal });
  window.addEventListener('online', syncAll, { signal });
  syncAll();

  return () => {
    stopping.abort();
    clearTimer();
    stopWatching();
    stopWatchingCollections();
  };
}

async function watchForAgents(signal: AbortSignal): Promise<void> {
  while (!signal.aborted) {
    await new Promise((resolve) => setTimeout(resolve, AGENT_CHECK));
    const isWatched = !signal.aborted && document.visibilityState === 'visible';
    // A board with a problem waits for a real change.
    if (isWatched) await syncBoards({ isFull: true, isRetry: true });
  }
}

export function CloudSync() {
  const session = useSession();
  const { isOn, isPro, local, ownMarks } = useSyncing();
  const hasAgents = useSyncStore((state) => state.hasAgents);
  const boardId = useBoardStore((state) => state.currentBoard?.id);
  const isLoading = useBoardStore((state) => state.isLoading);
  const isWatching = isOn && isPro && hasAgents && ownMarks.some((mark) => mark.boardId === boardId);
  const syncAccount = local?.accountId;
  const hasOwnerLeft = syncAccount !== undefined && isSomeoneElse(session, syncAccount);

  useEffect(() => {
    if (!hasOwnerLeft) return;
    const leaving = new AbortController();
    void stopUnlessOwnerIsBack(syncAccount, leaving.signal);
    return () => leaving.abort();
  }, [hasOwnerLeft, syncAccount]);

  useEffect(() => (isOn && !isLoading ? keepBoardListFresh() : undefined), [isLoading, isOn]);

  useEffect(() => useSyncStore.setState({ isOn }), [isOn]);

  useEffect(() => (isOn && syncAccount ? startSending(syncAccount) : undefined), [isOn, isPro, boardId, syncAccount]);

  useEffect(() => {
    if (!isWatching) return;
    const watch = new AbortController();
    void watchForAgents(watch.signal);
    return () => watch.abort();
  }, [isWatching]);

  return (
    <>
      <SyncOffer />
      <SignOutDialog />
    </>
  );
}
