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

async function deliver(
  room: Room,
  authorName: string,
  { id: commentId, threadId, text, createdAt, place }: OutgoingComment,
): Promise<SendOutcome> {
  const body = toCommentBody(text);
  const metadata = { authorName, writtenAt: createdAt };

  if (place) {
    try {
      await room.createThread({ threadId, commentId, body, metadata: place, commentMetadata: metadata });
      return 'sent';
    } catch (error) {
      if (!hasStatus(error, CONFLICT)) throw error;
      // An earlier try may have started the thread with a comment that was deleted here since.
    }
  }

  try {
    await room.createComment({ threadId, commentId, body, metadata });
    return 'sent';
  } catch (error) {
    if (hasStatus(error, CONFLICT)) return 'known';
    if (hasStatus(error, NOT_FOUND)) return 'orphaned';
    throw error;
  }
}

/** Safe to repeat: Liveblocks accepts an id once, even after what it named was deleted. */
export async function sendComment(room: Room, authorName: string, comment: OutgoingComment): Promise<SendOutcome> {
  const outcome = await deliver(room, authorName, comment);
  if (comment.isResolved) {
    await room.markThreadAsResolved(comment.threadId).catch((error: unknown) => {
      if (!hasStatus(error, NOT_FOUND)) throw error;
    });
  }
  return outcome;
}
