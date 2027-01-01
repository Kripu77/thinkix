'use client';

import { useEffect, useState } from 'react';
import { PlaitOperation, type PlaitBoard } from '@plait/core';
import { isSameElement, useOptionalSyncBus, type BoardElement } from '@thinkix/collaboration';
import { forgetUnsavedEdit, keepUnsavedEdit, saveUnsavedEdits, useBoardStore } from '@thinkix/storage';
import { getHeldCamera } from '@/features/board/utils/camera';
import { askToKeepBoards } from '../ask-to-keep-boards';

const SAVE_DELAY = 500;

interface UseAutoSaveOptions {
  board: PlaitBoard | null;
  enabled?: boolean;
}

const getViewportToSave = (board: PlaitBoard) => getHeldCamera(board) ?? board.viewport;

export function saveCanvas(boardId: string, board: PlaitBoard, editedInRoomId?: string, retriedEditAt?: number) {
  return useBoardStore.getState().saveBoard({
    id: boardId,
    elements: board.children,
    viewport: getViewportToSave(board),
    theme: board.theme,
  }, editedInRoomId, retriedEditAt);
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
    const isViewHeld = getHeldCamera(board) !== undefined;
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

    const saving = new Set<Promise<boolean>>();
    const lastEdit = { at: 0, hasFailed: false, keptAt: 0 };

    const save = (): Promise<boolean> => {
      clearTimeout(timer);
      timer = undefined;
      if (!hasNewContent) {
        return useBoardStore.getState().saveBoard({ id: boardId, viewport: getViewportToSave(board) }, editedInRoomId);
      }
      hasNewContent = false;
      const saved = saveCanvas(boardId, board, editedInRoomId, lastEdit.hasFailed ? lastEdit.at : undefined).then((isSaved) => {
        saving.delete(saved);
        hasNewContent ||= !isSaved;
        lastEdit.hasFailed = !isSaved;
        if (isSaved) void askToKeepBoards();
        if (isSaved && lastEdit.keptAt && !hasNewContent && saving.size === 0) {
          void forgetUnsavedEdit(boardId, lastEdit.keptAt).catch((error) => console.error('A saved edit is still kept:', error));
          lastEdit.keptAt = 0;
        }
        return isSaved;
      });
      saving.add(saved);
      return saved;
    };
    const flush = async () => {
      const inFlight = await Promise.all(timer || hasNewContent ? [save()] : saving);
      return !inFlight.includes(false);
    };
    const flushWhenLeaving = () => {
      if (timer && !lastEdit.hasFailed) void flush();
    };
    const keepBeforeClosing = () => {
      if (hasNewContent || saving.size > 0) {
        const { children: elements, theme } = board;
        lastEdit.keptAt = lastEdit.at;
        keepUnsavedEdit({ id: boardId, elements, theme, viewport: getViewportToSave(board), updatedAt: lastEdit.at, roomId: editedInRoomId });
      }
      flushWhenLeaving();
    };
    const flushWhenHidden = () => {
      if (document.visibilityState === 'hidden') flushWhenLeaving();
    };

    const settleAfterReturn = async ({ persisted }: PageTransitionEvent) => {
      if (!persisted) return;
      await saveUnsavedEdits().catch((error) => console.error('An unsaved edit is still waiting:', error));
      await useBoardStore.getState().refreshBoards();
    };

    const scheduleSave = (isOnlyView = false) => {
      hasNewContent ||= !isOnlyView;
      if (!isOnlyView) Object.assign(lastEdit, { at: Date.now(), hasFailed: false });
      const { openRoom } = useBoardStore.getState();
      editedInRoomId = openRoom?.boardId === boardId ? openRoom.roomId : undefined;
      clearTimeout(timer);
      timer = setTimeout(save, SAVE_DELAY);
    };

    const stopWatching = onBoardChange(board, scheduleSave);
    const stopRemote = syncBus?.subscribeToRemoteChanges((elements) => {
      if (!timer && !isStored(elements)) scheduleSave();
    });
    document.addEventListener('visibilitychange', flushWhenHidden);
    window.addEventListener('pagehide', keepBeforeClosing);
    window.addEventListener('pageshow', settleAfterReturn);
    useBoardStore.setState({ saveOpenCanvas: flush });

    return () => {
      stopWatching();
      stopRemote?.();
      document.removeEventListener('visibilitychange', flushWhenHidden);
      window.removeEventListener('pagehide', keepBeforeClosing);
      window.removeEventListener('pageshow', settleAfterReturn);
      useBoardStore.setState({ saveOpenCanvas: undefined });
      void flush();
    };
  }, [board, boardId, enabled, previousCanvas, syncBus]);
}
