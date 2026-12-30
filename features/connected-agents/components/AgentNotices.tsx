'use client';

import { useEffect } from 'react';
import { useAgentEvents, useYjsCollaboration } from '@thinkix/collaboration';
import { getOrCreateName } from '@thinkix/collaboration/user-identity';
import { useAccountName, useSession } from '@/features/account/account-store';
import { focusAndRevealElements } from '@/features/board/utils';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { noticeChange, shareWithAgents } from '../agents-store';
import { playIn } from '../play-in';

export function AgentNotices({ roomId }: { roomId: string }) {
  const isSignedIn = useSession().status === 'signed-in';
  const personName = useAccountName();
  const { board } = useBoardState();
  const { doc } = useYjsCollaboration();

  useAgentEvents((event) => {
    if (!board || !doc) return;
    if (event.type === 'agent-drawing') return playIn(board, doc, event.added);
    const { touched, changeId: id, ...change } = event;
    const show = () => focusAndRevealElements(board, board.children.filter((element) => touched.includes(element.id)));
    noticeChange(roomId, { ...change, id, at: Date.now() }, touched.length > 0 ? show : undefined);
  });

  useEffect(() => {
    if (isSignedIn) shareWithAgents(getOrCreateName(personName)).catch(console.error);
  }, [isSignedIn, personName, roomId]);

  return null;
}
