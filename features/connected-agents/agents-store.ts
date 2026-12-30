import { listSharedBoards } from '@thinkix/storage';
import { toast } from '@thinkix/ui';
import { create } from 'zustand';
import { describeChange, describeUndo } from './words';

const CHANGE_TOAST = 'agent-change';

export interface AgentBoard {
  id?: string;
  roomId?: string;
  name: string;
  isJoined?: true;
}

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
  turnsOnWhenShared: boolean;
  boards: AgentBoard[];
  apps: ConnectedApp[];
  lastChange: LastChange | null;
}

export const useAgentsStore = create<AgentsStore>(() => ({
  isDialogOpen: false,
  turnsOnWhenShared: false,
  boards: [],
  apps: [],
  lastChange: null,
}));

export function openAgents(): void {
  toast.dismiss(CHANGE_TOAST);
  useAgentsStore.setState({ isDialogOpen: true, turnsOnWhenShared: false, boards: [], lastChange: null });
}
export const closeAgents = () => useAgentsStore.setState({ isDialogOpen: false });

async function send<Answer>(method: 'POST' | 'DELETE', path: string, body: object): Promise<Answer> {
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
    const shared = await listSharedBoards();
    const roomIds = shared.map(({ roomId }) => roomId);
    const { boards: turnedOn, apps } = await send<Pick<AgentsStore, 'boards' | 'apps'>>('POST', '', { roomIds });
    const listed = shared
      .map((board) => ({
        ...board,
        id: turnedOn.find(({ roomId }) => roomId === board.roomId)?.id,
        isNewest: shared.find(({ boardId }) => boardId === board.boardId) === board,
      }))
      .filter(({ id, isNewest }) => id || isNewest)
      .map((board) => (board.isNewest ? board : { ...board, name: `${board.name} (older link)` }));
    const elsewhere = turnedOn.filter(({ roomId }) => !roomId);
    useAgentsStore.setState({ boards: [...listed, ...elsewhere], apps });
  });

export const readLastChange = (roomId: string) =>
  attempt('The last change could not be read', async () => {
    const { change } = await send<{ change: LastChange | null }>('POST', '/last-change', { roomId });
    useAgentsStore.setState({ lastChange: change });
  });

// Each share makes a new room, and an agent could pick the old one.
async function turnOffOlderRooms(roomId?: string): Promise<void> {
  const shared = await listSharedBoards();
  const boardId = shared.find((board) => board.roomId === roomId)?.boardId;
  const roomIds = shared.filter((board) => board.boardId === boardId && board.roomId !== roomId).map((board) => board.roomId);
  if (roomIds.length === 0) return;
  const { boards } = await send<Pick<AgentsStore, 'boards'>>('POST', '', { roomIds });
  for (const board of boards) {
    if (board.roomId) await send('DELETE', '/boards', { id: board.id });
  }
}

export async function saveBoard({ id, roomId, name }: AgentBoard, isOn: boolean, personName: string): Promise<void> {
  if (!isOn) return send('DELETE', '/boards', { id });
  await send('POST', '/boards', { roomId, name, personName });
  await turnOffOlderRooms(roomId);
}

export const switchBoard = (board: AgentBoard, isOn: boolean, personName: string) =>
  attempt(`“${board.name}” was not turned ${isOn ? 'on' : 'off'}`, async () => {
    await saveBoard(board, isOn, personName);
    await readAgents();
  });

export const findMadeBoard = (id: string) => send<{ roomId: string; name: string }>('POST', '/open', { id });

export const disconnectApp = ({ id, name }: ConnectedApp) =>
  attempt(`${name} was not disconnected`, async () => {
    await send('DELETE', '/apps', { id });
    useAgentsStore.setState(({ apps }) => ({ apps: apps.filter((app) => app.id !== id) }));
    toast(`${name} is disconnected`, { description: 'What it already read stays with it.' });
  });

export const undoChange = (roomId: string, changeId: string) =>
  attempt('That change was not undone', async () => {
    const { skippedCount } = await send<{ skippedCount: number }>('POST', '/undo', { roomId, changeId });
    useAgentsStore.setState(({ lastChange }) => ({ lastChange: lastChange?.id === changeId ? null : lastChange }));
    toast('Undone', { id: CHANGE_TOAST, description: describeUndo(skippedCount), action: undefined });
  });

export function noticeChange(roomId: string, change: LastChange): void {
  useAgentsStore.setState({ lastChange: change });
  toast(describeChange(change), {
    id: CHANGE_TOAST,
    description: undefined,
    action: { label: 'Undo', onClick: () => void undoChange(roomId, change.id) },
  });
}
