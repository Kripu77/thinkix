'use client';

import { useEffect, useState } from 'react';
import { PlaitOperation, type PlaitBoard, type Viewport } from '@plait/core';
import { isSameElement, useOptionalSyncBus, type BoardElement } from '@thinkix/collaboration';
import { useBoardStore } from '@thinkix/storage';

const SAVE_DELAY = 500;

interface UseAutoSaveOptions {
  board: PlaitBoard | null;
  enabled?: boolean;
}

const heldViewports = new WeakMap<PlaitBoard, Viewport>();

export const getHeldViewport = (board: PlaitBoard) => heldViewports.get(board);

/** Saves `viewport` in place of what is on screen, until it is given null. */
export function holdViewport(board: PlaitBoard, viewport: Viewport | null): void {
  if (viewport) heldViewports.set(board, viewport);
  else heldViewports.delete(board);
}

const getViewportToSave = (board: PlaitBoard) => getHeldViewport(board) ?? board.viewport;

export function saveCanvas(boardId: string, board: PlaitBoard, editedInRoomId?: string) {
  return useBoardStore.getState().saveBoard({
    id: boardId,
    elements: board.children,
    viewport: getViewportToSave(board),
    theme: board.theme,
  }, editedInRoomId);
}

function changesBoard(operation: PlaitOperation): boolean {
  if (operation.type === 'set_node') {
    return JSON.stringify(operation.properties) !== JSON.stringify(operation.newProperties);
  }
  return !PlaitOperation.isSetSelectionOperation(operation);
}

function onBoardChange(board: PlaitBoard, listener: (isOnlyView: boolean) => void): () => void {
  const { afterChange } = board;
  board.afterChange = () => {
    afterChange();
    const isViewHeld = heldViewports.has(board);
    const changes = board.operations.filter(
      (operation) => changesBoard(operation) && !(isViewHeld && PlaitOperation.isSetViewportOperation(operation)),
    );
    if (changes.length > 0) listener(changes.every(PlaitOperation.isSetViewportOperation));
  };
  return () => {
    board.afterChange = afterChange;
  };
}

function isStored(elements: BoardElement[]): boolean {
  const stored = (useBoardStore.getState().currentBoard?.elements ?? []) as BoardElement[];
  return elements.length === stored.length && elements.every((element, index) => isSameElement(stored[index], element));
}

export function useAutoSave({ board, enabled = true }: UseAutoSaveOptions) {
  const [boardId] = useState(() => useBoardStore.getState().currentBoard?.id);
  const [previousCanvas] = useState(board);
  const syncBus = useOptionalSyncBus()?.syncBus;

  useEffect(() => {
    if (!board || !boardId || !enabled || board === previousCanvas) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    let editedInRoomId: string | undefined;
    let hasNewContent = false;

    const save = () => {
      clearTimeout(timer);
      timer = undefined;
      if (!hasNewContent) {
        void useBoardStore.getState().saveBoard({ id: boardId, viewport: getViewportToSave(board) }, editedInRoomId);
        return;
      }
      hasNewContent = false;
      void saveCanvas(boardId, board, editedInRoomId).then((isSaved) => {
        hasNewContent ||= !isSaved;
      });
    };
    const flush = () => {
      if (timer) save();
    };
    const flushWhenHidden = () => {
      if (document.visibilityState === 'hidden') flush();
    };

    const scheduleSave = (isOnlyView = false) => {
      hasNewContent ||= !isOnlyView;
      editedInRoomId = useBoardStore.getState().openRoom?.roomId;
      clearTimeout(timer);
      timer = setTimeout(save, SAVE_DELAY);
    };

    const stopWatching = onBoardChange(board, scheduleSave);
    const stopRemote = syncBus?.subscribeToRemoteChanges((elements) => {
      if (!timer && !isStored(elements)) scheduleSave();
    });
    document.addEventListener('visibilitychange', flushWhenHidden);
    window.addEventListener('pagehide', flush);

    return () => {
      stopWatching();
      stopRemote?.();
      document.removeEventListener('visibilitychange', flushWhenHidden);
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [board, boardId, enabled, previousCanvas, syncBus]);
}
