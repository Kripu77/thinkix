'use client';

import { useEventListener } from '@liveblocks/react';
import { readAgentEvent, type AgentEvent } from '../agent-change';

const OUR_SERVER = -1;

export function useAgentEvents(onEvent: (event: AgentEvent) => void): void {
  useEventListener(({ connectionId, event }) => {
    const agentEvent = connectionId === OUR_SERVER && readAgentEvent(event);
    if (agentEvent) onEvent(agentEvent);
  });
}
