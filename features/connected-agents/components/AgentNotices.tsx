'use client';

import { useEffect } from 'react';
import { useAgentEvents, useYjsCollaboration } from '@thinkix/collaboration';
import { getOrCreateName } from '@thinkix/collaboration/user-identity';
import { useAccountName, useSession } from '@/features/account/account-store';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { noticeChange, shareWithAgents } from '../agents-store';
import { playIn } from '../play-in';

export function AgentNotices({ roomId }: { roomId: string }) {
  const isSignedIn = useSession().status === 'signed-in';
  const personName = useAccountName();
  const { board } = useBoardState();
  const { doc } = useYjsCollaboration();

  useAgentEvents((event) => {
    if (event.type === 'agent-changed') noticeChange(roomId, { ...event, id: event.changeId, at: Date.now() });
    else if (board && doc) playIn(board, doc, event.added);
  });

  useEffect(() => {
    if (isSignedIn) shareWithAgents(getOrCreateName(personName)).catch(console.error);
  }, [isSignedIn, personName, roomId]);

  return null;
}
