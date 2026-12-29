'use client';

import { useEffect, useMemo } from 'react';
import { useYjsCollaboration } from '@thinkix/collaboration';
import { useAssistantComments, useRoomComments, type CommentThread } from '@thinkix/collaboration/comments';
import { useBoardStore, useWaitingComments } from '@thinkix/storage';
import { toast } from '@thinkix/ui';
import { STICKY, addWaiting, createWaitingChanges, type BoardComments } from '../board-comments';
import { NEW_COMMENT, useCommentStore } from '../comment-store';
import { useSending } from '../use-sending';

const NOTHING: never[] = [];

/** Whether the thread, or the comment being changed, is still there to hold a draft. */
function hasBox(threads: CommentThread[], targetId: string) {
  return (
    targetId === NEW_COMMENT ||
    threads.some(({ id, comments }) => id === targetId || comments.some((comment) => comment.id === targetId))
  );
}

/** Someone deleted what these words answered or changed, so no box shows them any more. */
function handBackDrafts(threads: CommentThread[]) {
  const { drafts, setDraft } = useCommentStore.getState();
  for (const [targetId, text] of Object.entries(drafts)) {
    if (!text?.trim() || hasBox(threads, targetId)) continue;
    setDraft(targetId);
    toast.error('That comment was deleted before you sent this', { ...STICKY, description: text });
  }
}

const showRefusal = () => toast.error('That change to the comment wasn’t saved', STICKY);

/** Hands the open room's comments to the board, which is drawn outside the room. */
function LoadedCommentRoom({ roomId, boardId }: { roomId: string; boardId: string }) {
  const room = useRoomComments(showRefusal);
  const loaded = useWaitingComments('roomId', roomId);
  const waiting = loaded ?? NOTHING;
  const { isOnline } = useSending(waiting, room);
  const assistant = useAssistantComments();

  const comments = useMemo<BoardComments>(() => {
    const local = createWaitingChanges(waiting, boardId, roomId);
    const isWaiting = (id: string) => waiting.some((comment) => comment.id === id);
    const isThreadWaiting = (id: string) => waiting.some(({ threadId, place }) => threadId === id && place);
    return {
      threads: addWaiting(room.threads, waiting, room.user),
      user: room.user,
      isPrivate: false,
      isOnline,
      isLoading: room.isLoading || loaded === undefined,
      hasLoadError: room.hasLoadError,
      createThread: local.createThread,
      reply: local.reply,
      edit: (threadId, id, text) => (isWaiting(id) ? local : room).edit(threadId, id, text),
      remove: (threadId, id) => (isWaiting(id) ? local : room).remove(threadId, id),
      setResolved: (id, isResolved) => (isThreadWaiting(id) ? local : room).setResolved(id, isResolved),
      movePin: (id, x, y) => (isThreadWaiting(id) ? local : room).movePin(id, x, y),
    };
  }, [room, loaded, waiting, boardId, roomId, isOnline]);

  useEffect(
    () => useCommentStore.setState({ source: { boardId, comments, assistant } }),
    [boardId, comments, assistant],
  );
  useEffect(() => () => useCommentStore.setState({ source: null }), []);
  useEffect(() => {
    if (!comments.isLoading) handBackDrafts(comments.threads);
  }, [comments]);

  return null;
}

/** Liveblocks answers 404 for a new room's comments until someone has connected to it. */
export function CommentRoom() {
  const { doc } = useYjsCollaboration();
  const openRoom = useBoardStore((state) => state.openRoom);
  return doc && openRoom && <LoadedCommentRoom {...openRoom} />;
}
