'use client';

import { useEffect, useMemo } from 'react';
import {
  useCreateComment,
  useCreateThread,
  useDeleteComment,
  useEditComment,
  useEditThreadMetadata,
  useErrorListener,
  useMarkThreadAsResolved,
  useMarkThreadAsUnresolved,
  useThreads,
} from '@liveblocks/react';
import { useYjsCollaboration } from '../collaboration-room';
import { toCommentBody, toCommentThreads, toText } from './thread';
import type { CommentPlace } from './types';

const RETRY_MS = 5000;

export interface RefusedComment {
  text: string;
  /** Set when it was to start a thread. */
  place?: CommentPlace;
  /** The thread it was to answer, or the comment it was to change. */
  targetId?: string;
}

/** The room's comments. A change shows at once, and `onRefused` hears when the server takes it back. */
export function useBoardComments(onRefused: (comment?: RefusedComment) => void) {
  const { user } = useYjsCollaboration();
  const { threads, isLoading, error, hasFetchedAll, isFetchingMore, fetchMoreError, fetchMore } = useThreads();
  const createThread = useCreateThread();
  const createComment = useCreateComment();
  const editComment = useEditComment();
  const deleteComment = useDeleteComment();
  const editThreadMetadata = useEditThreadMetadata();
  const markResolved = useMarkThreadAsResolved();
  const markUnresolved = useMarkThreadAsUnresolved();

  useErrorListener(({ context: { type, threadId, commentId, body, metadata } }) => {
    // Nobody asked to save where a pin is, and the next move saves it again.
    if (!/(THREAD|COMMENT)\w*_ERROR$/.test(type) || type === 'EDIT_THREAD_METADATA_ERROR') return;
    if (!body) return onRefused();
    const text = toText(body);
    if (type === 'CREATE_THREAD_ERROR') return onRefused({ text, place: metadata as CommentPlace });
    onRefused({ text, targetId: type === 'EDIT_COMMENT_ERROR' ? commentId : threadId });
  });

  useEffect(() => {
    if (hasFetchedAll !== false || isFetchingMore) return;
    const timer = setTimeout(fetchMore, fetchMoreError ? RETRY_MS : 0);
    return () => clearTimeout(timer);
  }, [fetchMore, fetchMoreError, hasFetchedAll, isFetchingMore]);

  return useMemo(() => {
    const metadata = { authorName: user.name };
    return {
      threads: toCommentThreads(threads ?? []),
      userId: user.id,
      isLoading,
      hasLoadError: error !== undefined,
      createThread: (place: CommentPlace, text: string) =>
        createThread({ body: toCommentBody(text), metadata: place, commentMetadata: metadata }).id,
      movePin: (threadId: string, x: number, y: number) => editThreadMetadata({ threadId, metadata: { x, y } }),
      reply: (threadId: string, text: string) => createComment({ threadId, body: toCommentBody(text), metadata }),
      edit: (threadId: string, commentId: string, text: string) =>
        editComment({ threadId, commentId, body: toCommentBody(text) }),
      remove: (threadId: string, commentId: string) => deleteComment({ threadId, commentId }),
      setResolved: (threadId: string, isResolved: boolean) =>
        isResolved ? markResolved(threadId) : markUnresolved(threadId),
    };
  }, [
    threads,
    user,
    isLoading,
    error,
    createThread,
    editThreadMetadata,
    createComment,
    editComment,
    deleteComment,
    markResolved,
    markUnresolved,
  ]);
}

export type BoardComments = ReturnType<typeof useBoardComments>;
