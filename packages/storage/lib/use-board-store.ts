'use client';

import Dexie from 'dexie';
import { create } from 'zustand';
import { db, type BoardDto } from './db';
import { ThemeColorMode, type PlaitElement, type PlaitTheme, type Viewport } from '@plait/core';

export interface BoardMetadata {
  id: string;
  name: string;
  elementCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface Board {
  id: string;
  name: string;
  elements: PlaitElement[];
  viewport: Viewport;
  theme: PlaitTheme;
  createdAt: number;
  updatedAt: number;
}

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

interface RoomBoard {
  boardId: string;
  /** The board was shared from here and is not in the room yet. */
  isUnfilled: boolean;
}

interface BoardState {
  boards: BoardMetadata[];
  currentBoard: Board | null;
  isLoading: boolean;
  saveStatus: SaveStatus;
  openRoom: (RoomBoard & { roomId: string }) | null;
}

/** Without elements and theme, only the view is saved. */
type BoardContent = Pick<Board, 'id' | 'viewport'> & Partial<Pick<Board, 'elements' | 'theme'>>;

interface BoardActions {
  initialize: () => Promise<void>;
  createBoard: (name: string, content?: Partial<Pick<Board, 'elements' | 'theme' | 'viewport'>>) => Promise<Board>;
  switchBoard: (id: string) => Promise<Board | null>;
  linkRoom: (roomId: string, boardId: string) => Promise<void>;
  markRoomFilled: (roomId: string) => Promise<void>;
  openRoomBoard: (roomId: string) => Promise<RoomBoard>;
  setOpenRoom: (openRoom: BoardState['openRoom']) => void;
  deleteBoard: (id: string) => Promise<Board | null>;
  renameBoard: (id: string, name: string) => Promise<void>;
  /** Pass `editedInRoomId` when the room the changes were made in may have closed since. */
  saveBoard: (board: BoardContent, editedInRoomId?: string) => Promise<boolean>;
  updateBoardTheme: (id: string, theme: PlaitTheme) => Promise<void>;
}

type BoardStore = BoardState & BoardActions;

const ROOM_KEY_PREFIX = 'room:';
const roomKey = (roomId: string) => ROOM_KEY_PREFIX + roomId;

/** The IndexedDB database that keeps this browser's copy of a room. */
export const getRoomDatabaseName = (roomId: string) => `thinkix-room-${roomId}`;

function createSharedBoardName(boards: BoardDto[]): string {
  const names = new Set(boards.map(({ name }) => name));
  let name = 'Shared board';
  for (let number = 2; names.has(name); number++) name = `Shared board ${number}`;
  return name;
}

/** A room replaces the board it opens on, so work done without it must not stay linked to it. */
async function saveContent(
  { id, ...content }: BoardContent & { updatedAt: number },
  roomId: string | undefined,
): Promise<void> {
  await db.transaction('rw', db.boards, db.metadata, async () => {
    const [stored, metadata] = await Promise.all([db.boards.get(id), db.metadata.toArray()]);
    if (!stored) throw new Error('The board no longer exists');

    const rooms = metadata.filter(
      ({ key, value, isDetached }) => value === id && key.startsWith(ROOM_KEY_PREFIX) && !isDetached,
    );
    const openKey = roomId && roomKey(roomId);
    // Another tab took the board out of this room. The room keeps its own copy.
    if (openKey && !rooms.some(({ key }) => key === openKey)) return;

    const closedRooms = rooms.filter(({ key, isUnfilled }) => !isUnfilled && key !== openKey);
    const isDetached =
      closedRooms.length > 0 &&
      content.elements !== undefined &&
      JSON.stringify(stored.elements) !== JSON.stringify(content.elements);
    await Promise.all([
      db.boards.put({ ...stored, ...content }),
      isDetached && db.metadata.bulkPut(closedRooms.map((room) => ({ ...room, isDetached }))),
    ]);
  });
}

function createEmptyBoard(name: string): Board {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    name,
    elements: [],
    viewport: { zoom: 1 },
    theme: { themeColorMode: ThemeColorMode.default },
    createdAt: now,
    updatedAt: now,
  };
}

function mapBoardDtoToBoard(boardDto: BoardDto): Board {
  return {
    ...boardDto,
    elements: boardDto.elements as PlaitElement[],
    theme: boardDto.theme ?? { themeColorMode: ThemeColorMode.default },
  };
}

function toBoardMetadata({ id, name, elements, createdAt, updatedAt }: BoardDto): BoardMetadata {
  return { id, name, elementCount: elements.length, createdAt, updatedAt };
}

function applyBoardChanges(
  { boards, currentBoard }: BoardState,
  id: string,
  changes: Partial<Board>,
): Pick<BoardState, 'boards' | 'currentBoard'> {
  const { name, elements, updatedAt } = changes;
  return {
    boards: boards.map((board) =>
      board.id === id
        ? {
            ...board,
            name: name ?? board.name,
            elementCount: elements?.length ?? board.elementCount,
            updatedAt: updatedAt ?? board.updatedAt,
          }
        : board,
    ),
    currentBoard: currentBoard?.id === id ? { ...currentBoard, ...changes } : currentBoard,
  };
}

export const useBoardStore = create<BoardStore>()((set, get) => ({
  boards: [],
  currentBoard: null,
  isLoading: true,
  saveStatus: 'idle',
  openRoom: null,

  initialize: async () => {
    try {
      // One transaction, so a concurrent initialize (StrictMode, second tab) cannot create a second default board.
      const { boards, activeBoard } = await db.transaction('rw', db.boards, db.metadata, async () => {
        const storedBoards = await db.boards.toArray();
        if (storedBoards.length === 0) {
          const firstBoard = createEmptyBoard('My Board');
          await db.boards.add(firstBoard);
          storedBoards.push(firstBoard);
        }

        const activeId = (await db.metadata.get('activeBoardId'))?.value;
        const active = storedBoards.find(({ id }) => id === activeId) ?? storedBoards[0];
        if (active.id !== activeId) {
          await db.metadata.put({ key: 'activeBoardId', value: active.id });
        }
        return { boards: storedBoards, activeBoard: active };
      });

      set({
        boards: boards.map(toBoardMetadata),
        currentBoard: mapBoardDtoToBoard(activeBoard),
        isLoading: false,
      });
    } catch (error) {
      console.error('Failed to initialize board store:', error);
      set({ isLoading: false, saveStatus: 'error' });
    }
  },

  createBoard: async (name, content) => {
    const newBoard = { ...createEmptyBoard(name), ...content };
    await db.boards.add(newBoard);
    await db.metadata.put({ key: 'activeBoardId', value: newBoard.id });

    set((state) => ({
      boards: [...state.boards, toBoardMetadata(newBoard)],
      currentBoard: newBoard,
    }));
    return newBoard;
  },

  switchBoard: async (id) => {
    const boardDto = await db.boards.get(id);
    if (!boardDto) return null;

    const board = mapBoardDtoToBoard(boardDto);
    await db.metadata.put({ key: 'activeBoardId', value: id });
    set({ currentBoard: board });
    return board;
  },

  linkRoom: async (roomId, boardId) => {
    await db.metadata.put({ key: roomKey(roomId), value: boardId, isUnfilled: true });
  },

  markRoomFilled: async (roomId) => {
    await db.metadata.update(roomKey(roomId), { isUnfilled: undefined });
  },

  setOpenRoom: (openRoom) => set({ openRoom }),

  openRoomBoard: async (roomId) => {
    // Each room keeps its own board, so joining one never saves over the visitor's work.
    const { roomBoard, isUnfilled } = await db.transaction('rw', db.boards, db.metadata, async () => {
      const link = await db.metadata.get(roomKey(roomId));
      const linked = link && !link.isDetached && (await db.boards.get(link.value));
      if (linked) return { roomBoard: linked, isUnfilled: link.isUnfilled === true };

      const newBoard = createEmptyBoard(createSharedBoardName(await db.boards.toArray()));
      await db.boards.add(newBoard);
      await db.metadata.put({ key: roomKey(roomId), value: newBoard.id });
      return { roomBoard: newBoard, isUnfilled: false };
    });

    if (!get().boards.some(({ id }) => id === roomBoard.id)) {
      set((state) => ({ boards: [...state.boards, toBoardMetadata(roomBoard)] }));
    }
    if (get().currentBoard?.id !== roomBoard.id) await get().switchBoard(roomBoard.id);
    return { boardId: roomBoard.id, isUnfilled };
  },

  deleteBoard: async (id) => {
    const { boards, currentBoard } = get();
    if (!boards.some((board) => board.id === id)) return currentBoard;
    if (boards.length <= 1) throw new Error('Cannot delete the last board');

    if (currentBoard?.id === id) {
      const fallback = boards.find((board) => board.id !== id)!;
      if (!(await get().switchBoard(fallback.id))) {
        throw new Error(`Failed to open ${fallback.name} before deleting the active board`);
      }
    }

    const links = await db.transaction('rw', db.boards, db.metadata, db.comments, async () => {
      const metadata = await db.metadata.toArray();
      const roomLinks = metadata.filter(({ key, value }) => value === id && key.startsWith(ROOM_KEY_PREFIX));
      await Promise.all([
        db.boards.delete(id),
        db.metadata.bulkDelete(roomLinks.map(({ key }) => key)),
        db.comments.where({ boardId: id }).delete(),
      ]);
      return roomLinks;
    });
    for (const { key } of links) {
      void Dexie.delete(getRoomDatabaseName(key.slice(ROOM_KEY_PREFIX.length))).catch(() => {});
    }
    set((state) => ({ boards: state.boards.filter((board) => board.id !== id) }));
    return get().currentBoard;
  },

  renameBoard: async (id, name) => {
    const changes = { name, updatedAt: Date.now() };
    await db.boards.update(id, changes);
    set((state) => applyBoardChanges(state, id, changes));
  },

  saveBoard: async ({ id, viewport, elements, theme }, editedInRoomId) => {
    const { boards, openRoom } = get();
    if (!boards.some((board) => board.id === id)) return false;
    const openRoomId = openRoom?.boardId === id ? openRoom.roomId : undefined;
    set({ saveStatus: 'saving' });
    try {
      const changes = { viewport, ...(elements && { elements }), ...(theme && { theme }), updatedAt: Date.now() };
      await saveContent({ id, ...changes }, editedInRoomId ?? openRoomId);
      set((state) => ({ saveStatus: 'saved', ...applyBoardChanges(state, id, changes) }));
      return true;
    } catch (error) {
      console.error('Failed to save board:', error);
      set({ saveStatus: 'error' });
      return false;
    }
  },

  updateBoardTheme: async (id, theme) => {
    const changes = { theme, updatedAt: Date.now() };
    await db.boards.update(id, changes);
    set((state) => applyBoardChanges(state, id, changes));
  },
}));
