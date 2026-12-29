'use client';

import { useMemo } from 'react';
import { useRoom } from '@liveblocks/react';
import type { ThreadData } from '@liveblocks/client';
import { useYjsCollaboration } from '../collaboration-room';
import { toCommentBody, toCommentThreads } from './thread';
import type { CommentThread } from './types';

/** What the assistant can do with a room's comments. Each call settles once the server has answered. */
export interface AssistantComments {
  isConnected: () => boolean;
  list: () => Promise<CommentThread[]>;
  get: (threadId: string) => Promise<CommentThread | undefined>;
  reply: (threadId: string, text: string) => Promise<void>;
  setResolved: (threadId: string, isResolved: boolean) => Promise<void>;
}

export function useAssistantComments(): AssistantComments {
  const room = useRoom();
  const { user } = useYjsCollaboration();

  return useMemo(() => {
    const changedIds = new Set<string>();

    const get = async (threadId: string) => {
      const { thread } = await room.getThread(threadId);
      return thread && toCommentThreads([thread])[0];
    };

    return {
      isConnected: () => room.getStatus() === 'connected',
      get,
      async list() {
        const threads: ThreadData[] = [];
        let cursor: string | undefined;
        do {
          const page = await room.getThreads({ cursor });
          threads.push(...page.threads);
          cursor = page.nextCursor ?? undefined;
        } while (cursor);
        // Liveblocks' list lags behind a change that reading the thread itself already shows.
        const current = await Promise.all(
          toCommentThreads(threads).map((thread) => (changedIds.has(thread.id) ? get(thread.id) : thread)),
        );
        return current.filter((thread) => thread !== undefined);
      },
      async reply(threadId, text) {
        changedIds.add(threadId);
        await room.createComment({
          threadId,
          body: toCommentBody(text),
          metadata: { authorName: user.name, isAssistant: true },
        });
      },
      async setResolved(threadId, isResolved) {
        changedIds.add(threadId);
        await (isResolved ? room.markThreadAsResolved(threadId) : room.markThreadAsUnresolved(threadId));
      },
    };
  }, [room, user]);
}
