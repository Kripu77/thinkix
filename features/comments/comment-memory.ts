import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface CommentMemory {
  isHidden: boolean;
  /** When the newest comment this person has seen was written, by board. */
  seenAt: Record<string, number>;
}

/** What this browser remembers between visits. */
export const useCommentMemory = create<CommentMemory>()(
  persist((): CommentMemory => ({ isHidden: false, seenAt: {} }), { name: 'thinkix:comments' }),
);
