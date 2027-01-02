'use client';

import { create } from 'zustand';
import type { PlaitTheme } from '@plait/core';
import {
  addFirstBoard,
  addSecondCopy,
  createEmptyBoard,
  createFreeName,
  deleteRoomDatabases,
  detachRooms,
  findRooms,
  forgetNeverDrawn,
  getRoomDatabaseName,
  listBoards,
  readEditTime,
  readNeverDrawnId,
  rememberDeletedRooms,
  removeBoardRows,
  roomKey,
  toBoard,
  type Board,
  type BoardMetadata,
} from './board-rows';
import { db, type BoardDto } from './db';
import { makeRoomFor } from './make-room';
import { isSameContent, markSaved, readSyncAccount, recordSave } from './synced-boards';
import { forgetUnsavedEdit, readUnsavedEdits } from './unsaved-edits';

export { getRoomDatabaseName };
export type { Board, BoardMetadata };

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

interface RoomBoard {
  boardId: string;
  isUnfilled: boolean;
}

interface BoardState {
  boards: BoardMetadata[];
  currentBoard: Board | null;
  isLoading: boolean;
  saveStatus: SaveStatus;
  neverDrawnId?: string;
  openRoom: (RoomBoard & { roomId: string }) | null;
  saveOpenCanvas?: () => Promise<boolean>;
}

type BoardContent = Pick<Board, 'id' | 'viewport'> & Partial<Pick<Board, 'elements' | 'theme'>>;

interface BoardActions {
  initialize: () => Promise<void>;
  createBoard: (name: string, content?: Partial<Pick<Board, 'elements' | 'theme' | 'viewport'>>) => Promise<Board>;
  switchBoard: (id: string) => Promise<Board | null>;
  linkRoom: (roomId: string, boardId: string) => Promise<void>;
  markRoomFilled: (roomId: string) => Promise<void>;
  openRoomBoard: (roomId: string, name?: string) => Promise<RoomBoard>;
  setOpenRoom: (openRoom: BoardState['openRoom']) => void;
  deleteBoard: (id: string) => Promise<Board | null>;
  renameBoard: (id: string, name: string) => Promise<void>;
  saveBoard: (board: BoardContent, editedInRoomId?: string, retriedEditAt?: number) => Promise<boolean>;
  updateBoardTheme: (id: string, theme: PlaitTheme) => Promise<void>;
  refreshBoards: () => Promise<void>;
}

type BoardStore = BoardState & BoardActions;

const BOARD_TABLES = [db.boards, db.metadata, db.comments, db.syncMarks, db.syncDocs, db.pictures];

const applyChanges = (stored: BoardDto, changes: Partial<BoardDto> & { updatedAt: number }): BoardDto => ({
  ...stored,
  ...changes,
  editedAt: changes.elements || changes.theme ? changes.updatedAt : readEditTime(stored),
});

async function keepBoth(stored: BoardDto, { elements = [], theme, viewport }: Omit<BoardContent, 'id'>): Promise<void> {
  if (isSameContent(stored.elements, elements)) return;
  const ownerId = (await db.syncMarks.get(stored.id))?.accountId ?? stored.ownerId;
  await addSecondCopy({ ...stored, elements, theme, viewport, ownerId });
}

async function saveContent(
  { id, ...content }: BoardContent & { updatedAt: number },
  roomId: string | undefined,
  retriedEditAt?: number,
): Promise<void> {
  const isSaved = await makeRoomFor(() =>
    db.transaction('rw', BOARD_TABLES, async () => {
      const [stored, rooms] = await Promise.all([db.boards.get(id), findRooms(id)]);
      if (!stored) throw new Error('The board no longer exists');

      const openKey = roomId && roomKey(roomId);
      if (openKey && !rooms.some(({ key, isDetached }) => key === openKey && !isDetached)) return false;

      if (retriedEditAt && readEditTime(stored) >= retriedEditAt) {
        await keepBoth(stored, content);
        return false;
      }

      await db.boards.put(applyChanges(stored, content));
      await recordSave(stored, content);
      if (content.elements?.length && id === (await readNeverDrawnId())) await forgetNeverDrawn();
      const isEdited = rooms.length > 0 && content.elements && JSON.stringify(stored.elements) !== JSON.stringify(content.elements);
      if (isEdited) await detachRooms(id, openKey);
      return true;
    }),
  );
  if (isSaved && content.elements) markSaved(id, content.elements, content.theme);
}

export async function saveUnsavedEdits(): Promise<void> {
  for (const { roomId, ...edit } of await readUnsavedEdits()) {
    if (await db.boards.get(edit.id)) await saveContent(edit, roomId, edit.updatedAt);
    await forgetUnsavedEdit(edit.id, edit.updatedAt);
  }
}

async function openStoredBoard(id: string): Promise<Board | null> {
  const boardDto = await db.boards.get(id);
  if (!boardDto) return null;

  const board = toBoard(boardDto);
  await db.metadata.put({ key: 'activeBoardId', value: id });
  useBoardStore.setState({ currentBoard: board });
  return board;
}

const updateRow = (id: string, changes: Partial<BoardDto> & { updatedAt: number }) =>
  makeRoomFor(() =>
    db.transaction('rw', BOARD_TABLES, async () => {
      const stored = await db.boards.get(id);
      if (!stored) return;
      await db.boards.put(applyChanges(stored, changes));
      await recordSave(stored, changes);
    }),
  );

export async function loadBoards(): Promise<Board[]> {
  return (await db.boards.toArray()).map(toBoard);
}

const addToList = (boards: BoardMetadata[], { id, name, createdAt, updatedAt }: BoardDto) => [
  ...boards.filter((board) => board.id !== id),
  { id, name, createdAt, updatedAt },
];

function applyBoardChanges(
  { boards, currentBoard }: BoardState,
  id: string,
  changes: Partial<Board>,
): Pick<BoardState, 'boards' | 'currentBoard'> {
  return {
    boards: boards.map((board) => {
      const { name = board.name, updatedAt = board.updatedAt } = changes;
      return board.id === id ? { ...board, name, updatedAt } : board;
    }),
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
      await saveUnsavedEdits().catch((error) => console.error('An unsaved edit is still waiting:', error));
      const { boards, activeBoard, neverDrawnId } = await db.transaction('rw', db.boards, db.metadata, async () => {
        await addFirstBoard();
        const activeId = (await db.metadata.get('activeBoardId'))?.value ?? '';
        const active = (await db.boards.get(activeId)) ?? (await db.boards.toCollection().first())!;
        if (active.id !== activeId) {
          await db.metadata.put({ key: 'activeBoardId', value: active.id });
        }
        return { boards: await listBoards(), activeBoard: active, neverDrawnId: await readNeverDrawnId() };
      });

      set({
        boards,
        currentBoard: toBoard(activeBoard),
        neverDrawnId,
        isLoading: false,
      });
    } catch (error) {
      console.error('Failed to initialize board store:', error);
      set({ isLoading: false, saveStatus: 'error' });
    }
  },

  createBoard: async (name, content) => {
    const newBoard = { ...createEmptyBoard(name), ...content };
    await makeRoomFor(() =>
      db.transaction('rw', db.boards, db.metadata, async () => {
        await db.boards.add(newBoard);
        await db.metadata.put({ key: 'activeBoardId', value: newBoard.id });
        await forgetNeverDrawn();
      }),
    );

    set((state) => ({
      neverDrawnId: undefined,
      boards: addToList(state.boards, newBoard),
      currentBoard: newBoard,
    }));
    return newBoard;
  },

  switchBoard: async (id) => {
    const { saveOpenCanvas, currentBoard } = get();
    const isSaved = (await saveOpenCanvas?.()) ?? true;
    if (!isSaved && currentBoard && (await db.boards.get(currentBoard.id))) throw new Error('The open board is not saved yet');
    return openStoredBoard(id);
  },

  linkRoom: async (roomId, boardId) => {
    await db.metadata.put({ key: roomKey(roomId), value: boardId, isUnfilled: true, openedAt: Date.now() });
  },

  markRoomFilled: async (roomId) => {
    await db.metadata.update(roomKey(roomId), { isUnfilled: undefined });
  },

  setOpenRoom: (openRoom) => set({ openRoom }),

  openRoomBoard: async (roomId, name = 'Shared board') => {
    const { roomBoard, isUnfilled } = await makeRoomFor(() =>
      db.transaction('rw', db.boards, db.metadata, async () => {
        const link = await db.metadata.get(roomKey(roomId));
        const linked = link && !link.isDetached && (await db.boards.get(link.value));
        if (linked) {
          await db.metadata.update(link.key, { openedAt: Date.now() });
          return { roomBoard: linked, isUnfilled: link.isUnfilled === true };
        }

        const newBoard = createEmptyBoard(await createFreeName(name));
        await db.boards.add(newBoard);
        await db.metadata.put({ key: roomKey(roomId), value: newBoard.id, isJoined: true, openedAt: Date.now() });
        return { roomBoard: newBoard, isUnfilled: false };
      }),
    );

    if (!get().boards.some(({ id }) => id === roomBoard.id)) {
      set((state) => ({ boards: addToList(state.boards, roomBoard) }));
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
      if (!(await openStoredBoard(fallback.id))) {
        throw new Error(`Failed to open ${fallback.name} before deleting the active board`);
      }
    }

    const links = await db.transaction('rw', BOARD_TABLES, async () => {
      const mark = await db.syncMarks.get(id);
      const roomLinks = await removeBoardRows(id);
      await rememberDeletedRooms(roomLinks);
      if (mark && mark.accountId === (await readSyncAccount())) await db.syncMarks.put({ ...mark, isDeleted: true });
      return roomLinks;
    });
    deleteRoomDatabases(links);
    set((state) => ({ boards: state.boards.filter((board) => board.id !== id) }));
    return get().currentBoard;
  },

  renameBoard: async (id, name) => {
    const changes = { name, updatedAt: Date.now() };
    await updateRow(id, changes);
    set((state) => applyBoardChanges(state, id, changes));
  },

  saveBoard: async ({ id, viewport, elements, theme }, editedInRoomId, retriedEditAt) => {
    const { boards, openRoom } = get();
    if (!boards.some((board) => board.id === id)) return false;
    const openRoomId = openRoom?.boardId === id ? openRoom.roomId : undefined;
    set({ saveStatus: 'saving' });
    try {
      const changes = { viewport, ...(elements && { elements }), ...(theme && { theme }), updatedAt: Date.now() };
      await saveContent({ id, ...changes }, editedInRoomId ?? openRoomId, retriedEditAt);
      set((state) => ({
        saveStatus: 'saved',
        neverDrawnId: elements?.length && id === state.neverDrawnId ? undefined : state.neverDrawnId,
        ...applyBoardChanges(state, id, changes),
      }));
      if (retriedEditAt) await get().refreshBoards();
      return true;
    } catch (error) {
      console.error('Failed to save board:', error);
      set({ saveStatus: 'error' });
      return false;
    }
  },

  updateBoardTheme: async (id, theme) => {
    const changes = { theme, updatedAt: Date.now() };
    await updateRow(id, changes);
    set((state) => applyBoardChanges(state, id, changes));
  },

  refreshBoards: async () => {
    const boards = await listBoards();
    set(({ boards: before, currentBoard }) => {
      const open = before.find(({ id }) => id === currentBoard?.id);
      const found = boards.find(({ id }) => id === open?.id);
      if (open && !found) boards.push(open);
      const isRenamed = currentBoard && found && found.name !== currentBoard.name;
      return { boards, currentBoard: isRenamed ? { ...currentBoard, name: found.name } : currentBoard };
    });
  },
}));
