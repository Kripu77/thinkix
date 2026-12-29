'use client';

import { useEffect, useState } from 'react';
import { isSetSelectionOperation, type PlaitBoard } from '@plait/core';
import { useBoardStore } from '@thinkix/storage';

const SAVE_DELAY = 500;

interface UseAutoSaveOptions {
  board: PlaitBoard | null;
  enabled?: boolean;
}

export function saveCanvas(boardId: string, board: PlaitBoard) {
  return useBoardStore.getState().saveBoard({
    id: boardId,
    elements: board.children,
    viewport: board.viewport,
    theme: board.theme,
  });
}

function onContentChange(board: PlaitBoard, listener: () => void): () => void {
  const { afterChange } = board;
  board.afterChange = () => {
    afterChange();
    if (!board.operations.every(isSetSelectionOperation)) listener();
  };
  return () => {
    board.afterChange = afterChange;
  };
}

/** Mount once per stored board: every save goes to the board that was current at mount. */
export function useAutoSave({ board, enabled = true }: UseAutoSaveOptions) {
  const [boardId] = useState(() => useBoardStore.getState().currentBoard?.id);
  // Right after a switch the provider still holds the previous canvas, which must never save into this board.
  const [previousCanvas] = useState(board);

  useEffect(() => {
    if (!board || !boardId || !enabled || board === previousCanvas) return;

    let timer: ReturnType<typeof setTimeout> | undefined;

    const save = () => {
      clearTimeout(timer);
      timer = undefined;
      void saveCanvas(boardId, board);
    };
    const flush = () => {
      if (timer) save();
    };
    const flushWhenHidden = () => {
      if (document.visibilityState === 'hidden') flush();
    };

    const stopWatching = onContentChange(board, () => {
      clearTimeout(timer);
      timer = setTimeout(save, SAVE_DELAY);
    });
    document.addEventListener('visibilitychange', flushWhenHidden);
    window.addEventListener('pagehide', flush);

    return () => {
      stopWatching();
      document.removeEventListener('visibilitychange', flushWhenHidden);
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [board, boardId, enabled, previousCanvas]);
}
