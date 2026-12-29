import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface CommentMemory {
  isHidden: boolean;
  seenAt: Record<string, number>;
}

export const useCommentMemory = create<CommentMemory>()(
  persist((): CommentMemory => ({ isHidden: false, seenAt: {} }), { name: 'thinkix:comments' }),
);
