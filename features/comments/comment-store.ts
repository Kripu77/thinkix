import { create } from 'zustand';
import type { AssistantComments, BoardComments, CommentPlace } from '@thinkix/collaboration/comments';
import { useCommentMemory } from './comment-memory';

export const NEW_COMMENT = 'new';

interface CommentStore {
  /** Null while no shared room is open. */
  room: { boardId: string; comments: BoardComments; assistant: AssistantComments } | null;
  /** The list is open, and the next click on the board starts a comment. */
  isCommenting: boolean;
  /** Where the comment being written will go. */
  newPlace: CommentPlace | null;
  /** A thread's id, or NEW_COMMENT. See `isCommentOpen` for whether it is there to be read. */
  openedId: string | null;
  /** Unsent text by the id of the thread it answers or the comment it changes, or NEW_COMMENT. */
  drafts: Record<string, string | undefined>;
  startCommenting: (place?: CommentPlace) => void;
  stopCommenting: () => void;
  open: (id: string) => void;
  /** Forgets the new comment's place, unless something is written in it. */
  close: () => void;
  setDraft: (id: string, text?: string) => void;
  toggleHidden: () => void;
}

/** False once the opened thread is deleted, and while there is no room to write a new one in. */
export function isCommentOpen({ room, openedId }: CommentStore): boolean {
  return room !== null && (openedId === NEW_COMMENT || room.comments.threads.some(({ id }) => id === openedId));
}

export const useCommentStore = create<CommentStore>((set, get) => ({
  room: null,
  isCommenting: false,
  newPlace: null,
  openedId: null,
  drafts: {},
  startCommenting: (place) => {
    const newPlace = place ?? get().newPlace;
    useCommentMemory.setState({ isHidden: false });
    set({ isCommenting: true, newPlace, openedId: newPlace && NEW_COMMENT });
  },
  stopCommenting: () => {
    get().close();
    set({ isCommenting: false });
  },
  open: (openedId) => set({ openedId }),
  close: () =>
    set(({ drafts, newPlace }) => ({ openedId: null, newPlace: drafts[NEW_COMMENT]?.trim() ? newPlace : null })),
  setDraft: (id, text) => set(({ drafts }) => ({ drafts: { ...drafts, [id]: text } })),
  toggleHidden: () => {
    get().stopCommenting();
    useCommentMemory.setState(({ isHidden }) => ({ isHidden: !isHidden }));
  },
}));
