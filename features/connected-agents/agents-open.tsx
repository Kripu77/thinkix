'use client';

import { createContext, useContext, type ReactNode } from 'react';

const AgentsOpen = createContext(false);

export const useAreAgentsOpen = () => useContext(AgentsOpen);

export function AgentsOpenProvider({ isOpen, children }: { isOpen: boolean; children: ReactNode }) {
  return <AgentsOpen value={isOpen}>{children}</AgentsOpen>;
}
