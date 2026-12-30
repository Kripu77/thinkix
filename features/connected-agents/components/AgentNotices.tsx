'use client';

import { useAgentChanges } from '@thinkix/collaboration';
import { noticeChange } from '../agents-store';

export function AgentNotices({ roomId }: { roomId: string }) {
  useAgentChanges(({ changeId, added, ...change }) =>
    noticeChange(roomId, { ...change, id: changeId, addedCount: added.length, at: Date.now() }),
  );
  return null;
}
