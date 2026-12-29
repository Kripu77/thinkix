import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlaitElement } from '@plait/core';
import type { BoardDto, MetadataDto } from './db';

const { mockDb } = vi.hoisted(() => {
  const createTable = <T extends object>(key: keyof T) => {
    const rows = new Map<unknown, T>();
    return {
      rows,
      toArray: async () => [...rows.values()],
      get: async (id: unknown) => rows.get(id),
      add: async (row: T) => void rows.set(row[key], row),
      put: async (row: T) => void rows.set(row[key], row),
      delete: async (id: unknown) => void rows.delete(id),
      update: async (id: unknown, changes: Partial<T>) => {
        const row = rows.get(id);
        if (row) rows.set(id, { ...row, ...changes });
        return row ? 1 : 0;
      },
    };
  };

  let queue: Promise<unknown> = Promise.resolve();
  return {
    mockDb: {
      open: async () => {},
      boards: createTable<BoardDto>('id'),
      metadata: createTable<MetadataDto>('key'),
      // IndexedDB runs overlapping read-write transactions one after another.
      transaction: (_mode: string, _boards: unknown, _metadata: unknown, run: () => Promise<unknown>) =>
        (queue = queue.then(run)),
    },
  };
});

vi.mock('./db', () => ({ db: mockDb }));

import { useBoardStore } from './use-board-store';

const store = () => useBoardStore.getState();
const shape = { id: 'shape', type: 'geometry' } as PlaitElement;
const activeId = () => mockDb.metadata.rows.get('activeBoardId')?.value;

async function createBoards() {
  const a = await store().createBoard('A');
  const b = await store().createBoard('B');
  return { a, b };
}

describe('useBoardStore', () => {
  beforeEach(() => {
    mockDb.boards.rows.clear();
    mockDb.metadata.rows.clear();
    useBoardStore.setState({ boards: [], currentBoard: null, saveStatus: 'idle' });
  });

  it('creates one default board when initialized twice at once', async () => {
    await Promise.all([store().initialize(), store().initialize()]);
    expect(mockDb.boards.rows.size).toBe(1);
    expect(activeId()).toBe(store().currentBoard?.id);
  });

  it('opens the first board when the active one no longer exists', async () => {
    const { a } = await createBoards();
    await mockDb.metadata.put({ key: 'activeBoardId', value: 'gone' });
    await store().initialize();
    expect(store().currentBoard?.id).toBe(a.id);
    expect(activeId()).toBe(a.id);
  });

  it('switches to another board when deleting the active one', async () => {
    const { a, b } = await createBoards();
    expect((await store().deleteBoard(b.id))?.id).toBe(a.id);
    expect(store().currentBoard?.id).toBe(a.id);
    expect(store().boards.map(({ id }) => id)).toEqual([a.id]);
    expect(activeId()).toBe(a.id);
    expect(mockDb.boards.rows.has(b.id)).toBe(false);
  });

  it('stays on the current board when deleting another one', async () => {
    const { a, b } = await createBoards();
    expect((await store().deleteBoard(a.id))?.id).toBe(b.id);
    expect(activeId()).toBe(b.id);
  });

  it('refuses to delete the last board', async () => {
    const board = await store().createBoard('A');
    await expect(store().deleteBoard(board.id)).rejects.toThrow('Cannot delete the last board');
    expect(mockDb.boards.rows.size).toBe(1);
  });

  it('keeps a rename that happened before a save with the old name', async () => {
    const board = await store().createBoard('Old');
    await store().renameBoard(board.id, 'New');
    await store().saveBoard({ ...board, elements: [shape] });
    expect(mockDb.boards.rows.get(board.id)).toMatchObject({ name: 'New', elements: [shape] });
    expect(store().currentBoard).toMatchObject({ name: 'New', elements: [shape] });
    expect(store().boards[0]).toMatchObject({ name: 'New', elementCount: 1 });
  });

  it('does not bring back a deleted board with a late save', async () => {
    const { a, b } = await createBoards();
    await store().deleteBoard(a.id);
    await store().saveBoard({ ...a, elements: [shape] });
    expect([...mockDb.boards.rows.keys()]).toEqual([b.id]);
    expect(store().boards.map(({ id }) => id)).toEqual([b.id]);
  });

  it('reports a failed save until one succeeds', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const board = await store().createBoard('A');
    vi.spyOn(mockDb.boards, 'update').mockRejectedValueOnce(new Error('quota'));

    expect(await store().saveBoard(board)).toBe(false);
    expect(store().saveStatus).toBe('error');
    expect(await store().saveBoard(board)).toBe(true);
    expect(store().saveStatus).toBe('saved');
  });
});

describe('rooms', () => {
  it('opens a joined room on its own board and returns to it, leaving the visitor’s board alone', async () => {
    const { initialize, openRoomBoard, saveBoard, switchBoard } = useBoardStore.getState();
    await initialize();
    const own = useBoardStore.getState().currentBoard!;

    const [first, second] = await Promise.all([openRoomBoard('room-a'), openRoomBoard('room-a')]);
    expect(first).toBe(second);
    expect(first).not.toBe(own.id);
    expect(useBoardStore.getState().currentBoard?.id).toBe(first);

    const drawing = [{ id: 'x', type: 'geometry' }] as unknown as typeof own.elements;
    await saveBoard({ id: first, elements: drawing, viewport: own.viewport, theme: own.theme });
    expect((await switchBoard(own.id))?.elements).toEqual([]);
    expect(await openRoomBoard('room-a')).toBe(first);
    expect(useBoardStore.getState().currentBoard).toMatchObject({ elements: drawing, joinedRoomId: 'room-a' });
  });

  it('keeps the host on the board they shared', async () => {
    const { createBoard, linkRoom, openRoomBoard } = useBoardStore.getState();
    const shared = await createBoard('Plan');
    await linkRoom('room-b', shared.id);
    expect(await openRoomBoard('room-b')).toBe(shared.id);
    expect(useBoardStore.getState().currentBoard?.joinedRoomId).toBeUndefined();
  });
});
