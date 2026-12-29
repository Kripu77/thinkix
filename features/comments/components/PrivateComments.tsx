'use client';

import { useEffect, useMemo, useState } from 'react';
import { getOrCreateName } from '@thinkix/collaboration';
import { useWaitingComments } from '@thinkix/storage';
import { addWaiting, createWaitingChanges, type BoardComments } from '../board-comments';
import { useCommentStore } from '../comment-store';

const NOTHING: never[] = [];

/** Hands the board the comments of a board that is not shared. Give it the board's id as its key. */
export function PrivateComments({ boardId }: { boardId: string }) {
  const [user] = useState(() => ({ id: '', name: getOrCreateName() }));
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
