'use client';

import { useEffect, useState } from 'react';
import { PlaitOperation, type PlaitBoard } from '@plait/core';
import { isSameElement, useOptionalSyncBus, type BoardElement } from '@thinkix/collaboration';
import { useBoardStore } from '@thinkix/storage';

const SAVE_DELAY = 500;

interface UseAutoSaveOptions {
  board: PlaitBoard | null;
  enabled?: boolean;
}

export function saveCanvas(boardId: string, board: PlaitBoard, editedInRoomId?: string) {
  return useBoardStore.getState().saveBoard({
    id: boardId,
    elements: board.children,
    viewport: board.viewport,
    theme: board.theme,
  }, editedInRoomId);
}

// Opening a board measures its text again, and Plait then sets the values it already has.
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
    const changes = board.operations.filter(changesBoard);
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

/** Mount once per stored board: every save goes to the board that was current at mount. */
export function useAutoSave({ board, enabled = true }: UseAutoSaveOptions) {
  const [boardId] = useState(() => useBoardStore.getState().currentBoard?.id);
  // Right after a switch the provider still holds the previous canvas, which must never save into this board.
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
      // Another tab may hold newer shapes, so moving the view must not write the ones on this canvas.
      if (!hasNewContent) {
        void useBoardStore.getState().saveBoard({ id: boardId, viewport: board.viewport }, editedInRoomId);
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
    // Others may never pause, so their changes do not push a waiting save back.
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
