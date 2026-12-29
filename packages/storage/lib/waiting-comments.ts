'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { db, type WaitingCommentDto } from './db';

export type WaitingComment = WaitingCommentDto;

/** Comments that no room has yet, oldest first. Undefined while loading. */
export function useWaitingComments(owner: 'boardId' | 'roomId', id: string): WaitingComment[] | undefined {
  return useLiveQuery(async () => {
    try {
      return await db.comments.where(owner).equals(id).sortBy('createdAt');
    } catch (error) {
      console.error('Failed to read comments:', error);
      return [];
    }
  }, [owner, id]);
}

export async function addWaitingComment(comment: WaitingComment): Promise<void> {
  await db.comments.add(comment);
}

export async function editWaitingComment(id: string, text: string): Promise<void> {
  await db.comments.update(id, { text });
}

/** The rest of the thread stays where it is. */
export async function removeWaitingComment(id: string): Promise<void> {
  await db.transaction('rw', db.comments, async () => {
    const removed = await db.comments.get(id);
    await db.comments.delete(id);
    if (!removed?.place) return;
    const { threadId, place, isResolved } = removed;
    const [next] = await db.comments.where({ threadId }).sortBy('createdAt');
    if (next) await db.comments.update(next.id, { place, isResolved });
  });
}

export async function updateWaitingThread(
  threadId: string,
  changes: Partial<Pick<WaitingComment, 'place' | 'isResolved'>>,
): Promise<void> {
  await db.comments
    .where({ threadId })
    .and(({ place }) => place !== undefined)
    .modify(changes);
}

export async function forgetSentComments(ids: string[]): Promise<void> {
  await db.comments.bulkDelete(ids);
}

interface IdMakers {
  createThreadId: () => string;
  createCommentId: () => string;
}

/** Hands a board's own threads to the room it is being shared to. Repeating it changes nothing. */
export async function assignCommentsToRoom(
  boardId: string,
  roomId: string,
  { createThreadId, createCommentId }: IdMakers,
): Promise<void> {
  await db.transaction('rw', db.comments, async () => {
    const comments = await db.comments.where({ boardId }).toArray();
    for (const start of comments.filter(({ place }) => place)) {
      if (start.roomId === roomId) continue;
      const thread = comments.filter(({ threadId }) => threadId === start.threadId);
      // Another room may already hold these ids, and Liveblocks accepts an id only once anywhere.
      const wasTried = start.roomId !== undefined;
      const threadId = wasTried ? createThreadId() : start.threadId;
      await db.comments.bulkDelete(thread.map(({ id }) => id));
      await db.comments.bulkAdd(
        thread.map((comment) => ({ ...comment, id: wasTried ? createCommentId() : comment.id, threadId, roomId })),
      );
    }
  });
}
