import { create } from 'zustand';
import type { AssistantComments, CommentPlace } from '@thinkix/collaboration/comments';
import type { BoardComments } from './board-comments';
import { useCommentMemory } from './comment-memory';

export const NEW_COMMENT = 'new';

interface CommentStore {
  source: { boardId: string; comments: BoardComments; assistant: AssistantComments | null } | null;
  isCommenting: boolean;
  newPlace: CommentPlace | null;
  openedId: string | null;
  drafts: Record<string, string | undefined>;
  startCommenting: (place?: CommentPlace) => void;
  stopCommenting: () => void;
  open: (id: string) => void;
  close: () => void;
  setDraft: (id: string, text?: string) => void;
  toggleHidden: () => void;
}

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
