'use client';

import { useEventListener } from '@liveblocks/react';
import { readAgentChange, type AgentChange } from '../agent-change';

const OUR_SERVER = -1;

export function useAgentChanges(onChange: (change: AgentChange) => void): void {
  useEventListener(({ connectionId, event }) => {
    const change = connectionId === OUR_SERVER && readAgentChange(event);
    if (change) onChange(change);
  });
}
