import { create } from 'zustand';
import type { AssistantComments, CommentPlace } from '@thinkix/collaboration/comments';
import type { BoardComments } from './board-comments';
import { useCommentMemory } from './comment-memory';

export const NEW_COMMENT = 'new';

interface CommentStore {
  /** The open board's comments. Null until they can be reached. */
  source: { boardId: string; comments: BoardComments; assistant: AssistantComments | null } | null;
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

/** False once the opened thread is deleted, and while a new one could not be written. */
export function isCommentOpen({ source, openedId }: CommentStore): boolean {
  return source !== null && (openedId === NEW_COMMENT || source.comments.threads.some(({ id }) => id === openedId));
}

export const useCommentStore = create<CommentStore>((set, get) => ({
  source: null,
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
