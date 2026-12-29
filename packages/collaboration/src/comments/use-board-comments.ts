'use client';

import { useEffect, useMemo } from 'react';
import {
  useCreateComment,
  useCreateThread,
  useDeleteComment,
  useEditComment,
  useErrorListener,
  useMarkThreadAsResolved,
  useMarkThreadAsUnresolved,
  useThreads,
} from '@liveblocks/react';
import { useYjsCollaboration } from '../collaboration-room';
import { toCommentBody, toCommentThreads, toText } from './thread';
import type { CommentPlace } from './types';

/** The room's comments. Changes show at once; `onUndone` hears, with any text, when the server refused one. */
export function useBoardComments(onUndone: (text?: string) => void) {
  const { user } = useYjsCollaboration();
  const { threads, isLoading, error, hasFetchedAll, isFetchingMore, fetchMoreError, fetchMore } = useThreads();
  const createThread = useCreateThread();
  const createComment = useCreateComment();
  const editComment = useEditComment();
  const deleteComment = useDeleteComment();
  const markResolved = useMarkThreadAsResolved();
  const markUnresolved = useMarkThreadAsUnresolved();

  useErrorListener(({ context }) => {
    if (!/(THREAD|COMMENT)\w*_ERROR$/.test(context.type)) return;
    onUndone('body' in context && context.body ? toText(context.body) : undefined);
  });

  useEffect(() => {
    if (hasFetchedAll === false && !isFetchingMore && !fetchMoreError) fetchMore();
  }, [fetchMore, fetchMoreError, hasFetchedAll, isFetchingMore]);

  const metadata = { authorName: user.name };
  return {
    threads: useMemo(() => toCommentThreads(threads ?? []), [threads]),
    userId: user.id,
    isLoading,
    hasLoadError: error !== undefined,
    createThread: (place: CommentPlace, text: string) =>
      createThread({ body: toCommentBody(text), metadata: place, commentMetadata: metadata }).id,
    reply: (threadId: string, text: string) => createComment({ threadId, body: toCommentBody(text), metadata }),
    edit: (threadId: string, commentId: string, text: string) =>
      editComment({ threadId, commentId, body: toCommentBody(text) }),
    remove: (threadId: string, commentId: string) => deleteComment({ threadId, commentId }),
    setResolved: (threadId: string, isResolved: boolean) =>
      isResolved ? markResolved(threadId) : markUnresolved(threadId),
  };
}

export type BoardComments = ReturnType<typeof useBoardComments>;
