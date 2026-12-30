import { create } from 'zustand';
import type { ConnectorId } from './catalog';
import { listConnections, type Connection } from './connector-api';

interface ConnectionStore {
  connections?: Connection[];
  hasFailed: boolean;
}

export const useConnectionStore = create<ConnectionStore>(() => ({ hasFailed: false }));

export const useConnection = (id?: ConnectorId) =>
  useConnectionStore((state) => state.connections?.find(({ connector }) => connector === id));

export async function loadConnections(accountId: string): Promise<void> {
  useConnectionStore.setState({ hasFailed: false });
  try {
    useConnectionStore.setState({ connections: await listConnections(accountId) });
  } catch {
    useConnectionStore.setState({ hasFailed: true });
  }
}

export const forgetConnections = () => useConnectionStore.setState({ connections: undefined });

export function describeForAssistant({ access, state }: Connection): string {
  if (state !== 'working') return 'needs connecting again';
  return access === 'write' ? 'read and write' : 'read only';
}

export const listForAssistant = () =>
  useConnectionStore
    .getState()
    .connections?.map((connection) => `${connection.connector} (${describeForAssistant(connection)})`);
