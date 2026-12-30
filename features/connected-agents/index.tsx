'use client';

import dynamic from 'next/dynamic';
import type { ComponentProps } from 'react';
import { useAreAgentsOpen } from './agents-open';
import { useAgentsStore } from './agents-store';

const LazyDialog = dynamic(() => import('./components/AgentsDialog').then((mod) => mod.AgentsDialog), { ssr: false });
const LazyNotices = dynamic(() => import('./components/AgentNotices').then((mod) => mod.AgentNotices), { ssr: false });
const LazyApps = dynamic(() => import('./components/ConnectedApps').then((mod) => mod.ConnectedAppsCard), { ssr: false });

export function AgentsDialog(props: ComponentProps<typeof LazyDialog>) {
  return useAgentsStore((state) => state.isDialogOpen) && <LazyDialog {...props} />;
}

export const AgentNotices = (props: ComponentProps<typeof LazyNotices>) => useAreAgentsOpen() && <LazyNotices {...props} />;
export const ConnectedApps = () => useAreAgentsOpen() && <LazyApps />;

export { useAreAgentsOpen } from './agents-open';
export { openAgents, withdrawFromAgents } from './agents-store';
