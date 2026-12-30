'use client';

import { createContext, useContext, type ReactNode } from 'react';

const ProOpen = createContext(false);

export const useIsProOpen = () => useContext(ProOpen);

export function ProOpenProvider({ isProOpen, children }: { isProOpen: boolean; children: ReactNode }) {
  return <ProOpen value={isProOpen}>{children}</ProOpen>;
}
