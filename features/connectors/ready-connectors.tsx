'use client';

import { createContext, useContext, type ReactNode } from 'react';
import type { ConnectorId } from './catalog';

const ReadyConnectors = createContext<ConnectorId[]>([]);

export const useReadyConnectors = () => useContext(ReadyConnectors);

export function ReadyConnectorsProvider({ ready, children }: { ready: ConnectorId[]; children: ReactNode }) {
  return <ReadyConnectors value={ready}>{children}</ReadyConnectors>;
}
