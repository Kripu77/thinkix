import type { Room } from '@liveblocks/client';
import { HttpError } from '@liveblocks/core';
import type { CommentPlace } from '@thinkix/shared';
import { toCommentBody } from './thread';

export interface OutgoingComment {
  id: string;
  threadId: string;
  text: string;
  createdAt: number;
  /** Set when it starts the thread. */
  place?: CommentPlace;
  isResolved?: boolean;
}

/** `known`: an earlier try got through. `orphaned`: the thread it answers was deleted. */
export type SendOutcome = 'sent' | 'known' | 'orphaned';

const CONFLICT = 409;
const NOT_FOUND = 404;

const hasStatus = (error: unknown, status: number) => error instanceof HttpError && error.status === status;

/** Safe to repeat: Liveblocks accepts an id once, even after what it named was deleted. */
export async function sendComment(
  room: Room,
  authorName: string,
  { id: commentId, threadId, text, createdAt, place, isResolved }: OutgoingComment,
): Promise<SendOutcome> {
  const body = toCommentBody(text);
  const metadata = { authorName, writtenAt: createdAt };
  let outcome: SendOutcome = 'sent';

  try {
    if (place) await room.createThread({ threadId, commentId, body, metadata: place, commentMetadata: metadata });
    else await room.createComment({ threadId, commentId, body, metadata });
  } catch (error) {
    if (hasStatus(error, CONFLICT)) outcome = 'known';
    else if (!place && hasStatus(error, NOT_FOUND)) return 'orphaned';
    else throw error;
  }

  if (isResolved) {
    await room.markThreadAsResolved(threadId).catch((error: unknown) => {
      if (!hasStatus(error, NOT_FOUND)) throw error;
    });
  }
  return outcome;
}
