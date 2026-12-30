import type { ComponentType } from 'react';
import { toast } from '@thinkix/ui';
import { create } from 'zustand';
import { findConnector, UNUSED_DAYS, WARN_DAYS, type Access, type ConnectorId } from './catalog';
import { loadConnections, useConnectionStore } from './connection-store';
import { changeConnection, disconnect, goToLogin, type Connection, type ConnectionChange, type ReturnPath } from './connector-api';

const DAY_MS = 86_400_000;
const PHONE_WIDTH = '(width < 40rem)';

interface ConnectorStore {
  Detail: ComponentType | null;
  openId?: ConnectorId;
  isOpen: boolean;
  opener: Element | null;
}

export const useConnectorStore = create<ConnectorStore>(() => ({
  Detail: null,
  isOpen: false,
  opener: null,
}));

const loadDetail = (): Promise<ComponentType> =>
  matchMedia(PHONE_WIDTH).matches
    ? import('./components/ConnectorDrawer').then((module) => module.ConnectorDrawer)
    : import('./components/ConnectorDialog').then((module) => module.ConnectorDialog);

const preloadDetail = () => void loadDetail().catch(() => {});

export const DETAIL_PRELOAD = { onPointerEnter: preloadDetail, onFocus: preloadDetail };

export async function openDetail(id: ConnectorId): Promise<void> {
  const opener = document.activeElement;
  try {
    useConnectorStore.setState({ Detail: await loadDetail(), openId: id, isOpen: true, opener });
  } catch {
    toast.error('That did not open', { description: 'Check your connection, then reload the page.' });
  }
}

export const closeDetail = () => useConnectorStore.setState({ isOpen: false });

export const getReturnFocus = () => useConnectorStore.getState().opener as HTMLElement | null;

export async function startLogin(
  accountId: string,
  id: ConnectorId,
  access: Access,
  path: ReturnPath = '/connectors',
): Promise<void> {
  try {
    await goToLogin(accountId, id, access, path);
  } catch {
    toast.error(`${findConnector(id)?.name} did not open`, { description: 'Try again in a moment.' });
  }
}

export async function saveChange(accountId: string, id: ConnectorId, change: ConnectionChange): Promise<void> {
  const changed = await changeConnection(accountId, id, change);
  useConnectionStore.setState(({ connections }) => ({
    connections: connections?.map((connection) => (connection.connector === id ? changed : connection)),
  }));
}

export async function tryChange(accountId: string, id: ConnectorId, change: ConnectionChange): Promise<boolean> {
  try {
    await saveChange(accountId, id, change);
    return true;
  } catch {
    toast.error('That was not saved', { description: 'Check your connection, then try again.' });
    await loadConnections(accountId);
    return false;
  }
}

export async function endConnection(accountId: string, id: ConnectorId): Promise<void> {
  const name = findConnector(id)?.name;
  try {
    await disconnect(accountId, id);
    closeDetail();
    useConnectionStore.setState(({ connections }) => ({
      connections: connections?.filter(({ connector }) => connector !== id),
    }));
    toast(`${name} is disconnected`, { description: 'Our copy of the key and your always allow choices are deleted.' });
  } catch {
    toast.error(`${name} is still connected`, { description: 'Check your connection, then try again.' });
  }
}

export function describeState(connection: Connection, name: string): string {
  if (connection.state === 'unused') return `Key deleted after ${UNUSED_DAYS} days without use`;
  if (connection.state === 'ended') return `${name} ended this login`;
  return connection.accountName ? `Connected as ${connection.accountName}` : 'Connected';
}

export const describeAccess = (access: Access) => (access === 'write' ? 'Read and write' : 'Read only');

export function readDaysLeft({ state, endsAt }: Connection): number | undefined {
  const days = Math.ceil((Date.parse(endsAt) - Date.now()) / DAY_MS);
  return state === 'working' && days <= WARN_DAYS ? Math.max(days, 1) : undefined;
}
