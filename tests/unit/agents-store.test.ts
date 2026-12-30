import { afterEach, expect, it, vi } from 'vitest';
import { readAgents, saveBoard, useAgentsStore } from '@/features/connected-agents/agents-store';

vi.mock('@thinkix/storage', () => ({
  listSharedBoards: async () => [
    { boardId: 'plan', roomId: 'room-new', name: 'Plan' },
    { boardId: 'plan', roomId: 'room-old', name: 'Plan' },
    { boardId: 'plan', roomId: 'room-unused', name: 'Plan' },
    { boardId: 'trip', roomId: 'room-trip', name: 'Trip' },
  ],
}));

const listOn = () => useAgentsStore.getState().boards.map(({ id, name }) => [name, id]);

afterEach(() => vi.unstubAllGlobals());

it('keeps one link per board turned on, and shows an older one until then', async () => {
  const turnedOn = new Map([['room-old', 'id-old'], ['room-trip', 'id-trip']]);
  vi.stubGlobal('fetch', async (path: string, { method, body }: { method: string; body: string }) => {
    const { id, roomId, roomIds = [] } = JSON.parse(body);
    if (method === 'DELETE') turnedOn.forEach((on, room) => on === id && turnedOn.delete(room));
    else if (path.endsWith('/boards')) turnedOn.set(roomId, `id-${roomId}`);
    const boards = [...turnedOn].map(([room, on]) => ({ id: on, name: '', ...(roomIds.includes(room) && { roomId: room }) }));
    return Response.json({ boards, apps: [] });
  });

  await readAgents();
  expect(listOn()).toEqual([['Plan', undefined], ['Plan (older link)', 'id-old'], ['Trip', 'id-trip']]);

  await saveBoard({ roomId: 'room-new', name: 'Plan' }, true, 'Ada');
  await readAgents();
  expect(listOn()).toEqual([['Plan', 'id-room-new'], ['Trip', 'id-trip']]);
});
