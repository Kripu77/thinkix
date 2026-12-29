'use client';

import { useEffect } from 'react';
import { useYjsCollaboration } from '@thinkix/collaboration';
import { useAssistantComments, useBoardComments } from '@thinkix/collaboration/comments';
import { useBoardStore } from '@thinkix/storage';
import { toast } from '@thinkix/ui';
import { useCommentStore } from '../comment-store';

function reportUndone(text?: string) {
  toast.error(text ? 'Your comment wasn’t saved' : 'That change to the comment wasn’t saved', {
    description: text,
    duration: Infinity,
    closeButton: true,
  });
}

/** Hands the open room's comments to the board, which is drawn outside the room. */
function LoadedCommentRoom() {
  const boardId = useBoardStore((state) => state.currentBoard?.id);
  const comments = useBoardComments(reportUndone);
  const assistant = useAssistantComments();

  useEffect(() => {
    useCommentStore.setState({ room: boardId ? { boardId, comments, assistant } : null });
  });
  useEffect(() => () => useCommentStore.setState({ room: null }), []);

  return null;
}

/** Liveblocks answers 404 for a new room's comments until someone has connected to it. */
export function CommentRoom() {
  const { doc } = useYjsCollaboration();
  return doc && <LoadedCommentRoom />;
}
