'use client';

import dynamic from 'next/dynamic';
import { useEffect, type ComponentProps } from 'react';
import { useBoardStore } from '@thinkix/storage';
import { useSession } from '@/features/account/account-store';
import { useAreAgentsOpen } from './agents-open';
import { reopenAfterSignIn, useAgentsStore, withdrawOldRooms } from './agents-store';

const LazyDialog = dynamic(() => import('./components/AgentsDialog').then((mod) => mod.AgentsDialog), { ssr: false });
const LazyNotices = dynamic(() => import('./components/AgentNotices').then((mod) => mod.AgentNotices), { ssr: false });
const LazyApps = dynamic(() => import('./components/ConnectedApps').then((mod) => mod.ConnectedAppsCard), { ssr: false });

function useWithdrawals() {
  const areAgentsOpen = useAreAgentsOpen();
  const isSignedIn = useSession().status === 'signed-in';
  const boardCount = useBoardStore((state) => state.boards.length);

  useEffect(() => {
    if (areAgentsOpen && isSignedIn) withdrawOldRooms().catch(console.error);
  }, [areAgentsOpen, boardCount, isSignedIn]);
}

export function AgentsDialog(props: ComponentProps<typeof LazyDialog>) {
  useWithdrawals();
  useEffect(reopenAfterSignIn, []);
  return useAgentsStore((state) => state.isDialogOpen) && <LazyDialog {...props} />;
}

export const AgentNotices = (props: ComponentProps<typeof LazyNotices>) => useAreAgentsOpen() && <LazyNotices {...props} />;
export const ConnectedApps = () => useAreAgentsOpen() && <LazyApps />;

export { useAreAgentsOpen } from './agents-open';
export { openAgents } from './agents-store';
