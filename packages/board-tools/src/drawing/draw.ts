import { Transforms, type PlaitBoard } from '@plait/core';
import { FRAME_TYPE, insertFrame, type Frame } from '@thinkix/plait-utils';
import { getBoardThemeMode } from '@thinkix/shared';
import { DrawingParser } from 'thinkix-dsl';
import { findElement } from '../element-tree';
import { syncElementsForBoardTheme } from '../elements/theme-elements';
import { getSafeInsertPosition } from '../placement';
import type { RunToolOutput } from '../result-types';
import type { RunElk } from './graph-layout';
import { layoutDrawing } from './layout';
import { createDrawingId, reportDrawing } from './report';

export async function drawAtOnce(board: PlaitBoard, text: string, callId: string, runElk: RunElk): Promise<RunToolOutput> {
  const parser = new DrawingParser();
  parser.read(text, true);
  const idOf = (key: string) => createDrawingId(callId, key);
  const placed = await layoutDrawing(board, parser.blocks, getSafeInsertPosition(board), idOf, runElk);
  const elements = syncElementsForBoardTheme(placed.map(({ element }) => element), getBoardThemeMode(board.theme));
  const items = placed.map((item, index) => ({ ...item, element: elements[index] }));

  const backToFront = [...items.filter(({ isBackground }) => isBackground), ...items.filter(({ isBackground }) => !isBackground)];
  for (const { element, parentKey } of backToFront) {
    if (element.type === FRAME_TYPE) {
      insertFrame(board, element as Frame);
      continue;
    }
    const parent = parentKey && findElement(board.children, idOf(parentKey));
    const path = parent ? [...parent.path, parent.element.children?.length ?? 0] : [board.children.length];
    Transforms.insertNode(board, element, path);
  }
  const drawn = elements.flatMap(({ id }) => findElement(board.children, id)?.element ?? []);
  return reportDrawing(parser, drawn, board.children);
}
