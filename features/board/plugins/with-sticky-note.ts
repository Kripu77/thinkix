import {
  BoardTransforms,
  PlaitBoard,
  PlaitPointerType,
  RectangleClient,
  Transforms,
  addSelectedElement,
  clearSelectedElement,
  type PlaitPlugin,
  type Point,
} from '@plait/core';
import { editText, type PlaitGeometry } from '@plait/draw';
import { toBoardPoint } from '@thinkix/plait-utils';
import { STICKY_NOTE_POINTER } from '@/shared/constants';
import { withLastLook } from '@thinkix/board-tools/elements/last-look';
import { STICKY_SIZE, createStickyNoteElement, isStickyNote } from '@thinkix/board-tools/elements/sticky-note';
import { StickyNoteComponent, drawStickyPaper } from './sticky-note-component';

const MIN_DRAG = 8;
const MIN_SIZE = 80;

function computeStickyNotePoints([startX, startY]: Point, [endX, endY]: Point, zoom: number): [Point, Point] {
  const reach = Math.max(Math.abs(endX - startX), Math.abs(endY - startY));
  if (reach * zoom < MIN_DRAG) {
    const half = STICKY_SIZE / 2;
    return [[startX - half, startY - half], [startX + half, startY + half]];
  }

  const size = Math.max(reach, MIN_SIZE);
  const x = endX < startX ? startX - size : startX;
  const y = endY < startY ? startY - size : startY;
  return [[x, y], [x + size, y + size]];
}

export const withStickyNote: PlaitPlugin = (board: PlaitBoard) => {
  const { drawElement, isHit, pointerDown, pointerMove, pointerUp, pointerLeave, globalPointerUp } = board;
  let startPoint: Point | null = null;
  let preview: SVGGElement | null = null;

  const isStickyNoteActive = () => PlaitBoard.isInPointer(board, [STICKY_NOTE_POINTER]);
  const toPoint = ({ x, y }: PointerEvent) => toBoardPoint(board, x, y);

  const clearPreview = () => {
    window.removeEventListener('keydown', clearPreview, true);
    preview?.remove();
    preview = null;
  };

  const endCreation = () => {
    clearPreview();
    startPoint = null;
  };

  board.drawElement = (context) =>
    isStickyNote(context.element) ? StickyNoteComponent : drawElement(context);

  board.isHit = (element, point, isStrict) =>
    isStickyNote(element) ? board.isInsidePoint(element, point) : isHit(element, point, isStrict);

  board.pointerDown = (event: PointerEvent) => {
    if (isStickyNoteActive()) {
      startPoint = toPoint(event);
      return;
    }
    pointerDown(event);
  };

  board.pointerMove = (event: PointerEvent) => {
    if (!isStickyNoteActive()) {
      endCreation();
      pointerMove(event);
      return;
    }

    const point = toPoint(event);
    const points = computeStickyNotePoints(startPoint ?? point, point, board.viewport.zoom);
    const { fill } = withLastLook(createStickyNoteElement({ points }));
    clearPreview();
    preview = drawStickyPaper(RectangleClient.getRectangleByPoints(points), fill, 'preview');
    preview.setAttribute('opacity', '0.7');
    preview.setAttribute('pointer-events', 'none');
    preview.setAttribute('data-testid', 'sticky-preview');
    PlaitBoard.getElementTopHost(board).append(preview);
    window.addEventListener('keydown', clearPreview, true);
  };

  board.pointerUp = (event: PointerEvent) => {
    if (!startPoint || !isStickyNoteActive()) {
      endCreation();
      pointerUp(event);
      return;
    }

    const points = computeStickyNotePoints(startPoint, toPoint(event), board.viewport.zoom);
    endCreation();
    const element = withLastLook(createStickyNoteElement({ points }));
    Transforms.insertNode(board, element, [board.children.length]);
    clearSelectedElement(board);
    addSelectedElement(board, element);
    BoardTransforms.updatePointerType(board, PlaitPointerType.selection);
    requestAnimationFrame(() => {
      const created = board.children.find(({ id }) => id === element.id);
      if (created) editText(board, created as PlaitGeometry);
    });
  };

  board.pointerLeave = (event: PointerEvent) => {
    clearPreview();
    pointerLeave(event);
  };

  board.globalPointerUp = (event: PointerEvent) => {
    endCreation();
    globalPointerUp(event);
  };

  return board;
};
