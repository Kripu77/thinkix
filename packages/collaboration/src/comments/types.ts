import type { CommentPlace } from '@thinkix/shared';

type CommentAuthorship = {
  authorName: string;
  isAssistant?: boolean;
  agentAddress?: string;
  writtenAt?: number;
};

declare global {
  interface Liveblocks {
    ThreadMetadata: CommentPlace;
    CommentMetadata: CommentAuthorship;
  }
}

export interface BoardComment {
  id: string;
  authorId: string;
  authorName: string;
  isAssistant: boolean;
  agentAddress?: string;
  text: string;
  createdAt: Date;
  arrivedAt: Date;
  isEdited: boolean;
  isWaiting: boolean;
}

export interface CommentThread {
  id: string;
  isResolved: boolean;
  place: CommentPlace;
  comments: [BoardComment, ...BoardComment[]];
}
