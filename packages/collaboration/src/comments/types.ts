import type { CommentPlace } from '@thinkix/shared';

// Names travel with the comment because people here have no account to look up later.
type CommentAuthorship = {
  authorName: string;
  isAssistant?: boolean;
  /** The author's own clock, so nothing may rely on it. */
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
  /** Written by the assistant while `authorName` was using it. */
  isAssistant: boolean;
  text: string;
  /** When it was written, which can be long before anyone else could see it. */
  createdAt: Date;
  /** When it reached the room. */
  arrivedAt: Date;
  isEdited: boolean;
  /** Only this browser has it. */
  isWaiting: boolean;
}

export interface CommentThread {
  id: string;
  isResolved: boolean;
  place: CommentPlace;
  /** Never empty. The first one started the thread, and the rest are in the order they were written. */
  comments: [BoardComment, ...BoardComment[]];
}
