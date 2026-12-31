import { create } from 'zustand';
import { useAccountStore } from '@/features/account/account-store';
import type { Connector, ConnectorId } from './catalog';
import { listConnections, type Connection } from './connector-api';

const AFTER_SIGN_IN_KEY = 'thinkix-connect-after-sign-in';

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
    const connections = await listConnections(accountId);
    const { session } = useAccountStore.getState();
    if (session.status === 'signed-in' && session.id === accountId) useConnectionStore.setState({ connections });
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

export function signInToConnect({ id, name }: Connector): void {
  sessionStorage.setItem(AFTER_SIGN_IN_KEY, id);
  useAccountStore.setState({ isSignInOpen: true, signInTo: `connect ${name}` });
}

export function takeAfterSignIn(): ConnectorId | null {
  const id = sessionStorage.getItem(AFTER_SIGN_IN_KEY);
  sessionStorage.removeItem(AFTER_SIGN_IN_KEY);
  return id as ConnectorId | null;
}

useAccountStore.subscribe(({ isSignInOpen }, before) => {
  if (before.isSignInOpen && !isSignInOpen) takeAfterSignIn();
});
