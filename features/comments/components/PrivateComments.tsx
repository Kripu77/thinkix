'use client';

import { useEffect, useMemo } from 'react';
import { getOrCreateName } from '@thinkix/collaboration';
import { useWaitingComments } from '@thinkix/storage';
import { useAccountName } from '@/features/account';
import { addWaiting, createWaitingChanges, type BoardComments } from '../board-comments';
import { useCommentStore } from '../comment-store';

const NOTHING: never[] = [];

export function PrivateComments({ boardId }: { boardId: string }) {
  const accountName = useAccountName();
  const user = useMemo(() => ({ id: '', name: getOrCreateName(accountName) }), [accountName]);
  const loaded = useWaitingComments('boardId', boardId);
  const isLoading = loaded === undefined;
  const waiting = loaded ?? NOTHING;

  const comments = useMemo<BoardComments>(
    () => ({
      ...createWaitingChanges(waiting, boardId),
      threads: addWaiting([], waiting, user),
      user,
      isPrivate: true,
      isOnline: false,
      isLoading,
      hasLoadError: false,
    }),
    [waiting, boardId, user, isLoading],
  );

  useEffect(() => useCommentStore.setState({ source: { boardId, comments, assistant: null } }), [boardId, comments]);
  useEffect(() => () => useCommentStore.setState({ source: null }), []);

  return null;
}
