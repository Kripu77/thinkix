'use client';

import { createContext, useContext, type ReactNode } from 'react';

const McpAddress = createContext<string | undefined>(undefined);

export const useMcpAddress = () => useContext(McpAddress);
export const useAreAgentsOpen = () => Boolean(useMcpAddress());

export function AgentsOpenProvider({ mcpAddress, children }: { mcpAddress?: string; children: ReactNode }) {
  return <McpAddress value={mcpAddress}>{children}</McpAddress>;
}
