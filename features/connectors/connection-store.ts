import { create } from 'zustand';
import { signInFor, useAccountStore } from '@/features/account/account-store';
import type { Connector, ConnectorId } from './catalog';
import { listConnections, type Connection } from './connector-api';

const AFTER_SIGN_IN_KEY = 'thinkix-connect-after-sign-in';
const LONGEST_WAIT_MS = 5000;
const CHECK_EVERY_MS = 50;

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

function isLoading(): boolean {
  const { session, hasAskedForSession } = useAccountStore.getState();
  if (session.status === 'loading') return hasAskedForSession;
  const { connections, hasFailed } = useConnectionStore.getState();
  return session.status === 'signed-in' && !connections && !hasFailed;
}

export async function waitForConnections(signal: AbortSignal): Promise<void> {
  const giveUpAt = Date.now() + LONGEST_WAIT_MS;
  while (isLoading() && !signal.aborted && Date.now() < giveUpAt) {
    await new Promise((resolve) => setTimeout(resolve, CHECK_EVERY_MS));
  }
}

export const listForAssistant = () =>
  useConnectionStore
    .getState()
    .connections?.map((connection) => `${connection.connector} (${describeForAssistant(connection)})`);

export function signInToConnect({ id, name }: Connector): void {
  sessionStorage.setItem(AFTER_SIGN_IN_KEY, id);
  signInFor(`Then you can connect ${name}.`);
}

export function takeAfterSignIn(): ConnectorId | null {
  const id = sessionStorage.getItem(AFTER_SIGN_IN_KEY);
  sessionStorage.removeItem(AFTER_SIGN_IN_KEY);
  return id as ConnectorId | null;
}

useAccountStore.subscribe(({ isSignInOpen }, before) => {
  if (before.isSignInOpen && !isSignInOpen) takeAfterSignIn();
});
