'use client';

import { useEffect } from 'react';
import { useYjsCollaboration } from '@thinkix/collaboration';
import { useAssistantComments, useBoardComments, type RefusedComment } from '@thinkix/collaboration/comments';
import { useBoardStore } from '@thinkix/storage';
import { toast } from '@thinkix/ui';
import { NEW_COMMENT, useCommentStore } from '../comment-store';

function handleRefusal(comment?: RefusedComment) {
  const sticky = { duration: Infinity, closeButton: true };
  if (!comment) {
    toast.error('That change to the comment wasn’t saved', sticky);
    return;
  }

  const { text, place, targetId = NEW_COMMENT } = comment;
  const { drafts, setDraft, startCommenting } = useCommentStore.getState();
  const isBoxFree = !drafts[targetId]?.trim();
  if (isBoxFree) setDraft(targetId, text);
  if (isBoxFree && place) startCommenting(place);
  toast.error('Your comment wasn’t sent', {
    ...sticky,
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

  return null;
}

/** Liveblocks answers 404 for a new room's comments until someone has connected to it. */
export function CommentRoom() {
  const { doc } = useYjsCollaboration();
  return doc && <LoadedCommentRoom />;
}
