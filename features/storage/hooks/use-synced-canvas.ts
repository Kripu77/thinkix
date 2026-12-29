'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BoardTransforms, PlaitBoard } from '@plait/core';
import { isSameElement, useOptionalSyncBus, type BoardElement, type SyncBus } from '@thinkix/collaboration';
import type { BoardDoc } from '@thinkix/collaboration/board-doc';
import { getBoardThemeMode } from '@thinkix/shared';
import { openSyncedDoc, rememberCanvas, useBoardStore, useSyncDocId, watchSyncedDoc } from '@thinkix/storage';
import { getFittedViewport } from '@/features/board/utils/insertion';
import { showDoc } from '@/features/collaboration/show-doc';
import { holdOpen } from '@/features/sync/open-boards';
import { useSyncStore } from '@/features/sync/sync-store';

interface Canvas {
  board: PlaitBoard;
  boardId: string;
  syncBus: SyncBus;
}

function fitNewArrival({ board, boardId }: Canvas): void {
  if (useSyncStore.getState().arrivedId !== boardId) return;
  useSyncStore.setState({ arrivedId: undefined });
  const container = PlaitBoard.getBoardContainer(board).getBoundingClientRect();
  const { origination, zoom } = getFittedViewport(board, container);
  if (origination) BoardTransforms.updateViewport(board, origination, zoom);
}

function isShown({ children, theme }: PlaitBoard, doc: BoardDoc): boolean {
  const elements = doc.read();
  const isSameTheme = getBoardThemeMode(theme) === getBoardThemeMode(doc.theme);
  return isSameTheme && elements.length === children.length && elements.every((element, index) => isSameElement(children[index] as BoardElement, element));
}

async function bindCanvas(canvas: Canvas, signal: AbortSignal, leftRoomId?: string): Promise<void> {
  const { board, boardId, syncBus } = canvas;
  const opened = await openSyncedDoc(boardId, leftRoomId);
  if (!opened || signal.aborted) return;
  const { doc, hasLeftRoomBehind } = opened;

  const readCanvas = () => board.children as BoardElement[];
  const show = () => {
    showDoc(board, doc, syncBus);
    board.history = { undos: [], redos: [] };
  };

  if (hasLeftRoomBehind) doc.markShown(readCanvas(), board.theme);
  else doc.write(readCanvas(), board.theme);
  if (!isShown(board, doc)) show();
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
  const roomId = useBoardStore((state) => state.openRoom?.roomId);
  const docId = useSyncDocId(boardId);
  const leftRoomId = useRef<string>(undefined);

  // The room's own effect draws over what was stored.
  useLayoutEffect(() => {
    if (board && boardId) rememberCanvas(boardId, { elements: board.children as BoardElement[], theme: board.theme });
  }, [board, boardId]);

  useEffect(() => (boardId && docId ? holdOpen(boardId) : undefined), [boardId, docId]);

  useEffect(() => {
    if (roomId) leftRoomId.current = roomId;
    if (!board || !boardId || !syncBus || !docId || roomId) return;
    const controller = new AbortController();
    void bindCanvas({ board, boardId, syncBus }, controller.signal, leftRoomId.current).catch((error) =>
      console.error('Failed to open a synced board:', error),
    );
    leftRoomId.current = undefined;
    return () => controller.abort();
  }, [board, boardId, docId, roomId, syncBus]);
}
