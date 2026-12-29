import {
  BoardTransforms,
  PlaitBoard,
  PlaitPointerType,
  Transforms,
  toHostPoint,
  toViewBoxPoint,
  type PlaitPlugin,
  type Point,
} from '@plait/core';
import { STICKY_NOTE_POINTER, DEFAULT_STICKY_COLOR, STICKY_COLORS } from '@/shared/constants';
import { createStickyNoteElement } from '../utils/sticky-note';

const MIN_SIZE = 160;

function computeStickyNotePoints(start: Point, end: Point): [Point, Point] {
  const x = Math.min(start[0], end[0]);
  const y = Math.min(start[1], end[1]);
  return [
    [x, y],
    [x + Math.max(Math.abs(end[0] - start[0]), MIN_SIZE), y + Math.max(Math.abs(end[1] - start[1]), MIN_SIZE)],
  ];
}

function createPreview(): SVGRectElement {
  const { fill, stroke } = STICKY_COLORS[DEFAULT_STICKY_COLOR];
  const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  Object.entries({
    fill,
    stroke,
    'stroke-width': '1',
    opacity: '0.7',
    'pointer-events': 'none',
    'data-testid': 'sticky-preview-rect',
  }).forEach(([name, value]) => rect.setAttribute(name, value));
  return rect;
}

export const withStickyNote: PlaitPlugin = (board: PlaitBoard) => {
  const { pointerDown, pointerMove, pointerUp, globalPointerUp } = board;
  let startPoint: Point | null = null;
  let preview: SVGRectElement | null = null;

  const isStickyNoteActive = () => PlaitBoard.isInPointer(board, [STICKY_NOTE_POINTER]);
  const toBoardPoint = ({ x, y }: PointerEvent) => toViewBoxPoint(board, toHostPoint(board, x, y));

  const endCreation = () => {
    preview?.remove();
    preview = null;
    startPoint = null;
  };

  board.pointerDown = (event: PointerEvent) => {
    if (isStickyNoteActive()) {
      startPoint = toBoardPoint(event);
      return;
    }
    pointerDown(event);
  };

  board.pointerMove = (event: PointerEvent) => {
    if (!startPoint || !isStickyNoteActive()) {
      endCreation();
      pointerMove(event);
      return;
    }

    const [[x, y], [right, bottom]] = computeStickyNotePoints(startPoint, toBoardPoint(event));
    preview ??= PlaitBoard.getElementHost(board).appendChild(createPreview());
    Object.entries({ x, y, width: right - x, height: bottom - y }).forEach(([name, value]) =>
      preview?.setAttribute(name, String(value))
    );
  };

  board.pointerUp = (event: PointerEvent) => {
    if (!startPoint || !isStickyNoteActive()) {
      endCreation();
      pointerUp(event);
      return;
    }

    const points = computeStickyNotePoints(startPoint, toBoardPoint(event));
    endCreation();
    const element = createStickyNoteElement({ points, text: '', color: DEFAULT_STICKY_COLOR });
    Transforms.insertNode(board, element, [board.children.length]);
    BoardTransforms.updatePointerType(board, PlaitPointerType.selection);
  };

  board.globalPointerUp = (event: PointerEvent) => {
    endCreation();
    globalPointerUp(event);
  };

  return board;
};
