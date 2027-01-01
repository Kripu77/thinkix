import { PlaitBoard, RectangleClient, type Point } from '@plait/core';
import { syncElementsForBoardTheme } from '@thinkix/board-tools/elements/theme-elements';
import { insertCopies } from '@thinkix/board-tools/placement';
import { isBoardFileName, isCopiedExcalidraw, readBoardFile } from '@thinkix/file-utils';
import { toBoardPoint } from '@thinkix/plait-utils';
import { getBoardThemeMode } from '@thinkix/shared';
import { toast } from '@thinkix/ui';
import posthog from 'posthog-js';
import { isHanddrawn, turnOnHanddrawn } from './handdrawn-mode';
import { showImportChanges } from '../utils/show-import-changes';

async function addDrawing(board: PlaitBoard, reading: Promise<string>, [x, y]: Point, source: 'drop' | 'paste') {
  const { elements, changes, isSketchy } = await readBoardFile(board, await reading, isHanddrawn(board));
  if (!PlaitBoard.getBoardContainer(board).isConnected) return;
  showImportChanges(changes);
  if (elements.length === 0 && changes.length === 0) toast('This file is empty, so nothing was added');
  if (elements.length === 0) return;
  if (isSketchy) turnOnHanddrawn();

  const rects = elements.flatMap(({ points }) => (points ? [RectangleClient.getRectangleByPoints(points)] : []));
  const [centerX, centerY] = RectangleClient.getCenterPoint(RectangleClient.getBoundingRectangle(rects));
  insertCopies(board, syncElementsForBoardTheme(elements, getBoardThemeMode(board.theme)), [x - centerX, y - centerY]);
  posthog.capture('board_file_added', { source, element_count: elements.length });
}

export function addFileImport(board: PlaitBoard): PlaitBoard {
  const { drop, insertFragment } = board;

  const add = (reading: Promise<string>, point: Point, source: 'drop' | 'paste') =>
    void addDrawing(board, reading, point, source).catch((error: Error) =>
      toast.error('Nothing was added', { description: error.message }),
    );

  board.drop = (event) => {
    const file = event.dataTransfer?.files[0];
    if (!file || !isBoardFileName(file.name)) return drop(event);
    add(file.text(), toBoardPoint(board, event.x, event.y), 'drop');
    return true;
  };

  board.insertFragment = (clipboardData, targetPoint, operationType) => {
    const file = clipboardData?.files?.[0];
    const text = clipboardData?.text ?? '';
    if (file && isBoardFileName(file.name)) add(file.text(), targetPoint, 'paste');
    else if (isCopiedExcalidraw(text)) add(Promise.resolve(text), targetPoint, 'paste');
    else insertFragment(clipboardData, targetPoint, operationType);
  };

  return board;
}
