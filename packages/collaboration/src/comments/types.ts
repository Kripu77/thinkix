// Type aliases, not interfaces: Liveblocks metadata must be assignable to its index signature.
export type CommentPlace = {
  x: number;
  y: number;
  elementId?: string;
  /** Where on the element, from 0 to 1 across its unrotated box. */
  anchorX?: number;
  anchorY?: number;
};

// Names travel with the comment because people here have no account to look up later.
type CommentAuthorship = {
  authorName: string;
  isAssistant?: boolean;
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
  createdAt: Date;
  isEdited: boolean;
}

export interface CommentThread {
  id: string;
  isResolved: boolean;
  place: CommentPlace;
  /** Never empty. */
  comments: [BoardComment, ...BoardComment[]];
}
