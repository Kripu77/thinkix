import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlaitElement } from '@plait/core';
import type { BoardDto, MetadataDto, SyncDocDto, SyncMarkDto } from './db';

const { mockDb } = vi.hoisted(() => {
  const createTable = <T extends object>(key: keyof T) => {
    const rows = new Map<unknown, T>();
    return {
      rows,
      toArray: async () => [...rows.values()],
      toCollection: () => ({ first: async () => [...rows.values()][0] }),
      orderBy: (index: string) => {
        const fields = index.replace(/[[\]]/g, '').split('+') as (keyof T)[];
        const indexed = [...rows.values()].filter((row) => fields.every((field) => row[field] !== undefined));
        return {
          primaryKeys: async () => indexed.map((row) => row[key]),
          keys: async () => indexed.map((row) => (fields.length > 1 ? fields.map((field) => row[field]) : row[fields[0]])),
        };
      },
      count: async () => rows.size,
      get: async (id: unknown) => rows.get(id),
      add: async (row: T) => void rows.set(row[key], row),
      put: async (row: T) => void rows.set(row[key], row),
      bulkPut: async (added: T[]) => added.forEach((row) => rows.set(row[key], row)),
      delete: async (id: unknown) => void rows.delete(id),
      bulkDelete: async (ids: unknown[]) => ids.forEach((id) => rows.delete(id)),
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
      syncMarks: createTable<SyncMarkDto>('boardId'),
      syncDocs: createTable<SyncDocDto>('boardId'),
      comments: { where: () => ({ delete: async () => 0 }) },
      pictures: { delete: async () => {} },
      transaction: (_mode: string, ...tablesAndRun: unknown[]) => {
        const result = queue.then(tablesAndRun.at(-1) as () => Promise<unknown>);
        queue = result.catch(() => {});
        return result;
      },
    },
  };
});

vi.mock('./unsaved-edits', () => ({ readUnsavedEdits: async () => [] }));
vi.mock('./db', () => ({ db: mockDb, BOARD_LIST_INDEX: '[updatedAt+id+name+createdAt]' }));

import Dexie from 'dexie';
import { forgetDeletedRooms, sortOwnRooms } from './board-rows';
import { getRoomDatabaseName, useBoardStore } from './use-board-store';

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
    expect(store().boards[0]).toMatchObject({ name: 'New' });
  });

  it('does not bring back a deleted board with a late save', async () => {
    const { a, b } = await createBoards();
    await store().deleteBoard(a.id);
    await store().saveBoard({ ...a, elements: [shape] });
    expect(store().saveStatus).not.toBe('error');
    expect([...mockDb.boards.rows.keys()]).toEqual([b.id]);
    expect(store().boards.map(({ id }) => id)).toEqual([b.id]);
  });

  it('leaves the shapes another tab saved alone when only the view moved', async () => {
    const board = await store().createBoard('A');
    mockDb.boards.rows.set(board.id, { ...board, elements: [shape] });
    await store().saveBoard({ id: board.id, viewport: { zoom: 2 } });
    expect(mockDb.boards.rows.get(board.id)).toMatchObject({ elements: [shape], viewport: { zoom: 2 } });
  });

  it('says so when the board was deleted in another tab', async () => {
    const board = await store().createBoard('A');
    mockDb.boards.rows.delete(board.id);
    expect(await store().saveBoard({ ...board, elements: [shape] })).toBe(false);
    expect(store().saveStatus).toBe('error');
    expect(mockDb.boards.rows.size).toBe(0);
  });

  it('reports a failed save until one succeeds', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const board = await store().createBoard('A');
    vi.spyOn(mockDb.boards, 'put').mockRejectedValueOnce(new Error('quota'));

    expect(await store().saveBoard(board)).toBe(false);
    expect(store().saveStatus).toBe('error');
    expect(await store().saveBoard(board)).toBe(true);
    expect(store().saveStatus).toBe('saved');
  });
});

describe('rooms', () => {
  beforeEach(() => {
    mockDb.boards.rows.clear();
    mockDb.metadata.rows.clear();
    useBoardStore.setState({ boards: [], currentBoard: null, saveStatus: 'idle', openRoom: null });
  });

  it('opens a joined room on its own board and returns to it, leaving the visitor’s board alone', async () => {
    const { initialize, openRoomBoard, saveBoard, switchBoard } = useBoardStore.getState();
    await initialize();
    const own = useBoardStore.getState().currentBoard!;

    const [first, second] = await Promise.all([openRoomBoard('room-a'), openRoomBoard('room-a')]);
    expect(first).toEqual(second);
    expect(first.boardId).not.toBe(own.id);
    expect(useBoardStore.getState().currentBoard?.id).toBe(first.boardId);

    const drawing = [{ id: 'x', type: 'geometry' }] as unknown as typeof own.elements;
    await saveBoard({ id: first.boardId, elements: drawing, viewport: own.viewport, theme: own.theme }, 'room-a');
    expect((await switchBoard(own.id))?.elements).toEqual([]);
    expect(await openRoomBoard('room-a')).toEqual(first);
    expect(useBoardStore.getState().currentBoard?.elements).toEqual(drawing);
  });

  it('keeps the host on the board they shared, which fills the room only once', async () => {
    const { createBoard, linkRoom, markRoomFilled, openRoomBoard } = useBoardStore.getState();
    const shared = await createBoard('Plan');
    await linkRoom('room-b', shared.id);
    expect(await openRoomBoard('room-b')).toEqual({ boardId: shared.id, isUnfilled: true });
    await markRoomFilled('room-b');
    expect(await openRoomBoard('room-b')).toEqual({ boardId: shared.id, isUnfilled: false });
  });

  const solo = [{ id: 'solo', type: 'geometry' }] as unknown as PlaitElement[];
  const shareAsHost = async () => {
    const board = await store().createBoard('Plan', { elements: [shape] });
    await store().linkRoom('room-c', board.id);
    await store().markRoomFilled('room-c');
    return board.id;
  };
  const joinAsGuest = async () => {
    await store().initialize();
    return (await store().openRoomBoard('room-c')).boardId;
  };

  it.each([['host', shareAsHost], ['guest', joinAsGuest]])(
    'keeps what a %s edited alone, and opens the room on a new copy',
    async (_who, enterRoom) => {
      const boardId = await enterRoom();
      store().setOpenRoom({ roomId: 'room-c', boardId, isUnfilled: false });
      await store().saveBoard({ ...store().currentBoard!, elements: [shape] });
      store().setOpenRoom(null);

      await store().saveBoard({ ...store().currentBoard!, viewport: { zoom: 2 } });
      expect((await store().openRoomBoard('room-c')).boardId).toBe(boardId);

      await store().saveBoard({ ...store().currentBoard!, elements: solo });
      const { boardId: copyId } = await store().openRoomBoard('room-c');

      expect(copyId).not.toBe(boardId);
      expect(store().currentBoard?.elements).toEqual([]);
      expect((await store().switchBoard(boardId))?.elements).toEqual(solo);
    },
  );

  it('does not write a room over what another tab drew alone on the same board', async () => {
    const boardId = await shareAsHost();
    await store().saveBoard({ ...store().currentBoard!, elements: solo });
    expect(await store().saveBoard({ ...store().currentBoard!, elements: [shape] }, 'room-c')).toBe(true);
    expect((await store().switchBoard(boardId))?.elements).toEqual(solo);
  });

  it('stays linked when a change made in the room is saved just after leaving it', async () => {
    const boardId = await shareAsHost();
    await store().saveBoard({ ...store().currentBoard!, elements: solo }, 'room-c');
    expect((await store().openRoomBoard('room-c')).boardId).toBe(boardId);
  });

  it('keeps the host linked to a room their board never reached', async () => {
    const board = await store().createBoard('Plan');
    await store().linkRoom('room-d', board.id);
    await store().saveBoard({ ...board, elements: solo });
    expect((await store().openRoomBoard('room-d')).boardId).toBe(board.id);
  });

  it('removes this browser’s copy of the room with the board', async () => {
    const deleteDatabase = vi.spyOn(Dexie, 'delete').mockResolvedValue();
    const boardId = await joinAsGuest();
    await store().deleteBoard(boardId);
    expect(deleteDatabase).toHaveBeenCalledExactlyOnceWith(getRoomDatabaseName('room-c'));
    expect((await store().openRoomBoard('room-c')).boardId).not.toBe(boardId);
  });

  it('removes the copy of a room the board has since left, unless that room has a new board', async () => {
    const deleteDatabase = vi.spyOn(Dexie, 'delete').mockResolvedValue();
    deleteDatabase.mockClear();
    await store().initialize();
    const first = await shareAsHost();
    await store().saveBoard({ ...store().currentBoard!, elements: solo });
    const { boardId: second } = await store().openRoomBoard('room-c');
    await store().saveBoard({ ...store().currentBoard!, elements: solo });

    await store().deleteBoard(first);
    expect(deleteDatabase).not.toHaveBeenCalled();
    await store().deleteBoard(second);
    expect(deleteDatabase).toHaveBeenCalledExactlyOnceWith(getRoomDatabaseName('room-c'));
  });

  it('keeps the room a board was last opened in, and calls its others old', async () => {
    vi.useFakeTimers();
    await store().initialize();
    const boardId = store().currentBoard!.id;
    for (const roomId of ['room-x', 'room-y', 'room-z']) {
      vi.advanceTimersByTime(1000);
      await store().linkRoom(roomId, boardId);
    }
    vi.advanceTimersByTime(1000);
    await store().openRoomBoard('room-x');
    expect(await sortOwnRooms('me')).toEqual({
      boards: [{ roomId: 'room-x', name: store().currentBoard!.name }],
      oldRoomIds: ['room-z', 'room-y'],
    });

    for (const roomId of ['room-x', 'room-y', 'room-z']) await store().markRoomFilled(roomId);
    await store().saveBoard({ ...store().currentBoard!, elements: [shape] });
    expect(await sortOwnRooms('me')).toEqual({ boards: [], oldRoomIds: ['room-x', 'room-z', 'room-y'] });
    vi.useRealTimers();
  });

  it('gives up the rooms of a deleted board, and of boards that belong to another account', async () => {
    await store().initialize();
    const boardId = store().currentBoard!.id;
    await store().linkRoom('room-gone', boardId);
    await store().createBoard('Theirs');
    const theirs = store().currentBoard!.id;
    await store().linkRoom('room-other', theirs);
    await mockDb.boards.update(theirs, { ownerId: 'someone-else' });
    await store().deleteBoard(boardId);
    expect(await sortOwnRooms('me')).toEqual({ boards: [], oldRoomIds: ['room-other', 'room-gone'] });
    await forgetDeletedRooms(['room-gone']);
    expect((await sortOwnRooms('me')).oldRoomIds).toEqual(['room-other']);
  });

  it('leaves out a board from someone else’s link', async () => {
    await store().initialize();
    await store().linkRoom('room-mine', store().currentBoard!.id);
    await store().openRoomBoard('room-theirs');
    expect((await sortOwnRooms('me')).boards.map(({ roomId }) => roomId)).toEqual(['room-mine']);
  });

  it('numbers the copies of shared boards', async () => {
    await store().openRoomBoard('room-e');
    await store().openRoomBoard('room-f');
    expect(store().boards.map(({ name }) => name)).toEqual(['Shared board', 'Shared board 2']);
  });
});
