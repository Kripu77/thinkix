'use client';

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { BoardTransforms, PlaitBoard, type PlaitTheme } from '@plait/core';
import { isSameElement, useOptionalSyncBus, type BoardElement, type SyncBus } from '@thinkix/collaboration';
import type { BoardDoc } from '@thinkix/collaboration/board-doc';
import { getBoardThemeMode } from '@thinkix/shared';
import { openSyncedDoc, rememberCanvas, useBoardStore, useSyncDocId, watchSyncedDoc } from '@thinkix/storage';
import { getFittedViewport } from '@/features/board/utils/insertion';
import { syncElementsForBoardTheme } from '@thinkix/board-tools/elements/theme-elements';
import { showDoc } from '@/features/collaboration/show-doc';
import { holdOpen } from '@/features/sync/open-boards';
import { useSyncStore } from '@/features/sync/sync-store';

interface Canvas {
  board: PlaitBoard;
  boardId: string;
  syncBus: SyncBus;
}

interface LeftRoom {
  roomId: string;
  elements: BoardElement[];
  theme: PlaitTheme;
}

function fitNewArrival({ board, boardId }: Canvas): void {
  if (useSyncStore.getState().arrivedId !== boardId) return;
  useSyncStore.setState({ arrivedId: undefined });
  const container = PlaitBoard.getBoardContainer(board).getBoundingClientRect();
  const { origination, zoom } = getFittedViewport(board, container);
  if (origination) BoardTransforms.updateViewport(board, origination, zoom);
}

function isShown({ children, theme }: PlaitBoard, doc: BoardDoc): boolean {
  const mode = getBoardThemeMode(theme);
  const shown = syncElementsForBoardTheme(children, mode);
  const elements = syncElementsForBoardTheme(doc.read(), mode);
  if (mode !== getBoardThemeMode(doc.theme) || elements.length !== shown.length) return false;
  return elements.every((element, index) => isSameElement(shown[index] as BoardElement, element as BoardElement));
}

async function bindCanvas(canvas: Canvas, signal: AbortSignal, leftRoom: RefObject<LeftRoom | undefined>): Promise<void> {
  const { board, boardId, syncBus } = canvas;
  const opened = await openSyncedDoc(boardId, leftRoom.current?.roomId);
  if (!opened || signal.aborted) return;
  const { doc, hasLeftRoomBehind } = opened;

  const readCanvas = () => board.children as BoardElement[];
  const show = () => {
    if (isShown(board, doc)) return;
    showDoc(board, doc, syncBus);
    board.history = { undos: [], redos: [] };
  };

  if (hasLeftRoomBehind && leftRoom.current) doc.markShown(leftRoom.current.elements, leftRoom.current.theme);
  leftRoom.current = undefined;
  doc.write(readCanvas(), board.theme);
  show();
  fitNewArrival(canvas);

  const stopShowing = doc.onRemoteChange(show);
  const stopWatching = watchSyncedDoc(boardId, (stored) => {
    doc.write(readCanvas(), board.theme);
    doc.receive(stored);
  });
  signal.addEventListener('abort', () => {
    stopShowing();
    stopWatching();
  });
}

export function useSyncedCanvas(currentCanvas: PlaitBoard | null): void {
  const [boardId] = useState(() => useBoardStore.getState().currentBoard?.id);
  const [previousCanvas] = useState(currentCanvas);
  const board = currentCanvas === previousCanvas ? null : currentCanvas;
  const syncBus = useOptionalSyncBus()?.syncBus;
  const roomId = useBoardStore(({ openRoom }) => (openRoom?.boardId === boardId ? openRoom?.roomId : undefined));
  const docId = useSyncDocId(boardId);
  const leftRoom = useRef<LeftRoom>(undefined);

  // The room's own effect draws over what was stored.
  useLayoutEffect(() => {
    if (board && boardId) rememberCanvas(boardId, { elements: board.children as BoardElement[], theme: board.theme });
  }, [board, boardId]);

  useEffect(() => (boardId && docId ? holdOpen(boardId) : undefined), [boardId, docId]);

  useEffect(() => {
    if (!board || !roomId) return;
    leftRoom.current = undefined;
    return () => {
      leftRoom.current = { roomId, elements: board.children as BoardElement[], theme: board.theme };
    };
  }, [board, roomId]);

  useEffect(() => {
    if (!board || !boardId || !syncBus || !docId || roomId) return;
    const controller = new AbortController();
    void bindCanvas({ board, boardId, syncBus }, controller.signal, leftRoom).catch((error) =>
      console.error('Failed to open a synced board:', error),
    );
    return () => controller.abort();
  }, [board, boardId, docId, roomId, syncBus]);
}
