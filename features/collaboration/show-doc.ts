import type { PlaitBoard, PlaitTheme } from '@plait/core';
import type { BoardElement, SyncBus } from '@thinkix/collaboration';
import type { BoardDoc } from '@thinkix/collaboration/board-doc';
import { getBoardThemeMode } from '@thinkix/shared';
import { useBoardStore } from '@thinkix/storage';
import { refreshGrid } from '@/features/board/grid';

function applyTheme(board: PlaitBoard, theme: PlaitTheme) {
  const mode = getBoardThemeMode(theme);
  if (getBoardThemeMode(board.theme) !== mode) {
    board.theme = theme;
    refreshGrid(board);
  }

  const { currentBoard, updateBoardTheme } = useBoardStore.getState();
  if (currentBoard && getBoardThemeMode(currentBoard.theme) !== mode) {
    void updateBoardTheme(currentBoard.id, theme);
  }
}

export function showDoc(board: PlaitBoard, doc: BoardDoc, syncBus: SyncBus): void {
  if (doc.theme) applyTheme(board, doc.theme);
  syncBus.emitRemoteChange(doc.read());
  doc.markShown(board.children as BoardElement[], board.theme);
}
