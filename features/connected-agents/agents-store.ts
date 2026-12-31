import { forgetDeletedRooms, sortOwnRooms } from '@thinkix/storage';
import { toast } from '@thinkix/ui';
import { create } from 'zustand';
import { signIn, useAccountStore, type Provider } from '@/features/account/account-store';
import { describeUndo } from './words';

export const CHANGE_TOAST = 'agent-change';
const REOPEN_KEY = 'thinkix-agents-after-sign-in';

export interface ConnectedApp {
  id: string;
  name: string;
  canEdit: boolean;
  usedAt: string;
}

export interface LastChange {
  id: string;
  appName: string;
  at: number;
  addedCount: number;
  changedCount: number;
  removedCount: number;
}

interface AgentsStore {
  isDialogOpen: boolean;
  apps: ConnectedApp[];
  lastChange: LastChange | null;
}

export const useAgentsStore = create<AgentsStore>(() => ({
  isDialogOpen: false,
  apps: [],
  lastChange: null,
}));

export function openAgents(): void {
  toast.dismiss(CHANGE_TOAST);
  useAgentsStore.setState({ isDialogOpen: true, lastChange: null });
}

export function closeAgents(): void {
  sessionStorage.removeItem(REOPEN_KEY);
  useAgentsStore.setState({ isDialogOpen: false });
}

export function signInForAgents(provider: Provider): Promise<void> {
  sessionStorage.setItem(REOPEN_KEY, 'yes');
  return signIn(provider);
}

export function reopenAfterSignIn(): void {
  if (!sessionStorage.getItem(REOPEN_KEY)) return;
  sessionStorage.removeItem(REOPEN_KEY);
  openAgents();
}

async function send<Answer>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: object): Promise<Answer> {
  const response = await fetch(`/api/agents${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const answer = await response.json();
  if (!response.ok) throw new Error(answer.error);
  return answer;
}

async function attempt(failure: string, work: () => Promise<unknown>): Promise<boolean> {
  try {
    await work();
    return true;
  } catch (error) {
    toast.error(failure, { description: error instanceof Error ? error.message : 'Try again.' });
    return false;
  }
}

export const readAgents = () =>
  attempt('Your agents could not be read', async () => {
    const { apps } = await send<Pick<AgentsStore, 'apps'>>('GET', '');
    useAgentsStore.setState({ apps });
  });

export type AskedPlace = { roomId: string } | { boardId: string };

export const readLastChange = (place: AskedPlace) =>
  attempt('The last change could not be read', async () => {
    const { change } = await send<{ change: LastChange | null }>('POST', '/last-change', place);
    useAgentsStore.setState({ lastChange: change });
  });

// Each share makes a new room, and an agent could pick the old one.
export async function withdrawOldRooms() {
  const { session } = useAccountStore.getState();
  if (session.status !== 'signed-in') return [];
  const { boards, oldRoomIds } = await sortOwnRooms(session.id);
  if (oldRoomIds.length > 0) {
    // Another person here may still have theirs to withdraw.
    const { removedIds } = await send<{ removedIds: string[] }>('DELETE', '/boards', { roomIds: oldRoomIds });
    await forgetDeletedRooms(removedIds);
  }
  return boards;
}

export async function shareWithAgents(personName: string): Promise<void> {
  const boards = await withdrawOldRooms();
  if (boards.length > 0) await send('POST', '/boards', { boards, personName });
}

export const findMadeBoard = (id: string) => send<{ roomId?: string; name: string }>('POST', '/open', { id });

export const disconnectApp = ({ id, name }: ConnectedApp) =>
  attempt(`${name} was not disconnected`, async () => {
    await send('DELETE', '/apps', { id });
    useAgentsStore.setState(({ apps }) => ({ apps: apps.filter((app) => app.id !== id) }));
    toast(`${name} is disconnected`, { description: 'What it already read stays with it.' });
  });

export const undoChange = (place: AskedPlace, changeId: string) =>
  attempt('That change was not undone', async () => {
    const { skippedCount } = await send<{ skippedCount: number }>('POST', '/undo', { ...place, changeId });
    useAgentsStore.setState(({ lastChange }) => ({ lastChange: lastChange?.id === changeId ? null : lastChange }));
    toast('Undone', { description: describeUndo(skippedCount) });
  });
