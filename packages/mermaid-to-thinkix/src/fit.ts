import { createBoard, type RectangleClient } from '@plait/core';
import { BasicShapes, FlowchartSymbols, getCustomTextRectangle, type GeometryShapes } from '@plait/draw';
import { shape, type Label } from '@thinkix/board-tools/elements/builders';

export const TEXT_MARGIN = 12;
const GROWTH = 1.04;
const MEASURING_BOARD = createBoard([], {});

const TEXT_SHARE: Partial<Record<GeometryShapes, number>> = {
  [BasicShapes.ellipse]: 3 / 4,
  [BasicShapes.parallelogram]: 1 / 2,
  [BasicShapes.triangle]: 1 / 2,
  [FlowchartSymbols.preparation]: 2 / 3,
  [FlowchartSymbols.merge]: 2 / 3,
  [FlowchartSymbols.hardDisk]: 0.55,
};

function hasRoom(kind: GeometryShapes, rect: RectangleClient, label: Label): boolean {
  const share = TEXT_SHARE[kind];
  if (!share || rect.width * share >= label.rect.width + TEXT_MARGIN) return true;
  if (kind === FlowchartSymbols.hardDisk) return false;
  const widthWhenTight = 0;
  return getCustomTextRectangle(MEASURING_BOARD, shape(kind, rect, {}, label), widthWhenTight).width > 0;
}

export function growToFit(kind: GeometryShapes, rect: RectangleClient, label?: Label | null): RectangleClient {
  const isOneCharacter = label?.leaves.length === 1 && label.leaves[0].text.length === 1;
  if (!label || isOneCharacter || hasRoom(kind, rect, label)) return rect;
  const width = rect.width * GROWTH;
  const height = rect.height * GROWTH;
  const x = rect.x - (width - rect.width) / 2;
  const y = rect.y - (height - rect.height) / 2;
  return growToFit(kind, { x, y, width, height }, label);
}
