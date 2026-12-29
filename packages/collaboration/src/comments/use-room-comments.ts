'use client';

import { useEffect, useMemo } from 'react';
import {
  useDeleteComment,
  useEditThreadMetadata,
  useErrorListener,
  useMarkThreadAsResolved,
  useMarkThreadAsUnresolved,
  useRoom,
  useThreads,
} from '@liveblocks/react';
import { useYjsCollaboration } from '../collaboration-room';
import { sendComment, type OutgoingComment } from './send-comment';
import { toCommentBody, toCommentThreads } from './thread';

const RETRY_MS = 5000;

/** The comments a room has. `onRefused` hears when the server takes back a change that already showed. */
export function useRoomComments(onRefused: () => void) {
  const room = useRoom();
  const { user, isConnected, isRoomLoaded } = useYjsCollaboration();
  const { threads, isLoading, error, hasFetchedAll, isFetchingMore, fetchMoreError, fetchMore } = useThreads();
  const deleteComment = useDeleteComment();
  const editThreadMetadata = useEditThreadMetadata();
  const markResolved = useMarkThreadAsResolved();
  const markUnresolved = useMarkThreadAsUnresolved();

  useErrorListener(({ context: { type } }) => {
    // Nobody asked to save where a pin is, and the next move saves it again.
    if (/(THREAD|COMMENT)\w*_ERROR$/.test(type) && type !== 'EDIT_THREAD_METADATA_ERROR') onRefused();
  });

  useEffect(() => {
    if (hasFetchedAll !== false || isFetchingMore) return;
    const timer = setTimeout(fetchMore, fetchMoreError ? RETRY_MS : 0);
    return () => clearTimeout(timer);
  }, [fetchMore, fetchMoreError, hasFetchedAll, isFetchingMore]);

  return useMemo(
    () => ({
      threads: toCommentThreads(threads ?? []),
      user,
      // The board goes into the room before its comments.
      isReady: isConnected && isRoomLoaded,
      isLoading,
      hasLoadError: error !== undefined,
      /** Rejects when the comment may not have reached the room. */
      send: (comment: OutgoingComment) => sendComment(room, user.name, comment),
      /** Rejects when the change was not saved. */
      edit: async (threadId: string, commentId: string, text: string) => {
        await room.editComment({ threadId, commentId, body: toCommentBody(text) });
      },
      movePin: (threadId: string, x: number, y: number) => editThreadMetadata({ threadId, metadata: { x, y } }),
      remove: (threadId: string, commentId: string) => deleteComment({ threadId, commentId }),
      setResolved: (threadId: string, isResolved: boolean) =>
        isResolved ? markResolved(threadId) : markUnresolved(threadId),
    }),
    [
      room,
      threads,
      user,
      isConnected,
      isRoomLoaded,
      isLoading,
      error,
      editThreadMetadata,
      deleteComment,
      markResolved,
      markUnresolved,
    ],
  );
}

export type RoomComments = ReturnType<typeof useRoomComments>;
