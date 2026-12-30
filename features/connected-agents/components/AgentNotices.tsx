'use client';

import { useEffect } from 'react';
import { useAgentChanges } from '@thinkix/collaboration';
import { getOrCreateName } from '@thinkix/collaboration/user-identity';
import { useAccountName, useSession } from '@/features/account/account-store';
import { noticeChange, shareWithAgents } from '../agents-store';

export function AgentNotices({ roomId }: { roomId: string }) {
  const isSignedIn = useSession().status === 'signed-in';
  const personName = useAccountName();

  useAgentChanges(({ changeId, added, ...change }) =>
    noticeChange(roomId, { ...change, id: changeId, addedCount: added.length, at: Date.now() }),
  );

  useEffect(() => {
    if (isSignedIn) shareWithAgents(getOrCreateName(personName)).catch(console.error);
  }, [isSignedIn, personName, roomId]);

  return null;
}
