import { create } from 'zustand';
import type { AssistantComments, BoardComments, CommentPlace } from '@thinkix/collaboration/comments';

export const NEW_COMMENT = 'new';

interface CommentStore {
  /** Null while no shared room is open. */
  room: { boardId: string; comments: BoardComments; assistant: AssistantComments } | null;
  /** Where the comment being written will go. */
  newPlace: CommentPlace | null;
  /** A thread's id, or NEW_COMMENT. */
  openedId: string | null;
  startComment: (place: CommentPlace) => void;
}

export const useCommentStore = create<CommentStore>((set) => ({
  room: null,
  newPlace: null,
  openedId: null,
  startComment: (newPlace) => set({ newPlace, openedId: NEW_COMMENT }),
}));
