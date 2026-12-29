'use client';

import { useEffect } from 'react';
import { useYjsCollaboration } from '@thinkix/collaboration';
import {
  useAssistantComments,
  useBoardComments,
  type CommentThread,
  type RefusedComment,
} from '@thinkix/collaboration/comments';
import { useBoardStore } from '@thinkix/storage';
import { toast } from '@thinkix/ui';
import { NEW_COMMENT, useCommentStore } from '../comment-store';

const STICKY = { duration: Infinity, closeButton: true };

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

function handleRefusal(comment?: RefusedComment) {
  if (!comment) {
    toast.error('That change to the comment wasn’t saved', STICKY);
    return;
  }

  const { text, place, targetId = NEW_COMMENT } = comment;
  const { room, drafts, setDraft, startCommenting } = useCommentStore.getState();
  const isBoxFree = !drafts[targetId]?.trim() && hasBox(room?.comments.threads ?? [], targetId);
  if (isBoxFree) setDraft(targetId, text);
  if (isBoxFree && place) startCommenting(place);
  toast.error('Your comment wasn’t sent', {
    ...STICKY,
    description: isBoxFree ? 'It’s back in its box, so you can send it again.' : text,
  });
}

/** Hands the open room's comments to the board, which is drawn outside the room. */
function LoadedCommentRoom() {
  const boardId = useBoardStore((state) => state.currentBoard?.id);
  const comments = useBoardComments(handleRefusal);
  const assistant = useAssistantComments();

  useEffect(() => {
    useCommentStore.setState({ room: boardId ? { boardId, comments, assistant } : null });
  }, [boardId, comments, assistant]);
  useEffect(() => () => useCommentStore.setState({ room: null }), []);
  useEffect(() => {
    if (!comments.isLoading) handBackDrafts(comments.threads);
  }, [comments]);

  return null;
}

/** Liveblocks answers 404 for a new room's comments until someone has connected to it. */
export function CommentRoom() {
  const { doc } = useYjsCollaboration();
  return doc && <LoadedCommentRoom />;
}
