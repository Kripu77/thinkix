import {
  BoardTransforms,
  NS,
  PlaitBoard,
  PlaitHistoryBoard,
  PlaitPointerType,
  RectangleClient,
  createG,
  distanceBetweenPointAndPoint,
  getSelectedElements,
  idCreator,
  isMainPointer,
  toHostPoint,
  toViewBoxPoint,
  type Point,
} from '@plait/core';
import { RESIZE_HANDLE_DIAMETER, getRectangleResizeHandleRefs, withResize } from '@plait/common';
import { getFrameRect, isFrame } from '@thinkix/frames';
import { FRAME_POINTER } from '@/shared/constants';
import { editFrameName } from './frame-component';
import { getFrames, settleFrame } from './frame-members';
import { getFramePoints, insertFrame, resizeFrame } from './frame-shape';

const CLICK_REACH = 24;
const CLICK_SIZE = [960, 540] as const;
const SIZE_LABEL_HEIGHT = 32;

interface Drawing {
  start: Point;
  end: Point;
  isWide: boolean;
}

function drawPreview(board: PlaitBoard, points: [Point, Point]): SVGGElement {
  const { x, y, width, height } = RectangleClient.getRectangleByPoints(points);
  const { zoom } = board.viewport;
  const preview = createG();
  preview.classList.add('pointer-events-none');

  const outline = document.createElementNS(NS, 'rect');
  outline.setAttribute('vector-effect', 'non-scaling-stroke');
  outline.classList.add('fill-foreground/5', 'stroke-ring', 'stroke-2');
  Object.entries({ x, y, width, height, rx: 6 }).forEach(([name, value]) => outline.setAttribute(name, `${value}`));

  const label = document.createElementNS(NS, 'foreignObject');
  label.setAttribute('width', `${width * zoom}`);
  label.setAttribute('height', `${SIZE_LABEL_HEIGHT}`);
  label.setAttribute('transform', `translate(${x} ${y + height}) scale(${1 / zoom})`);
  label.classList.add('overflow-visible');
  const size = document.createElement('div');
  size.className =
    'relative left-1/2 mt-2 w-max -translate-x-1/2 rounded-sm bg-foreground px-1.5 py-0.5 text-xs text-background tabular-nums select-none';
  size.textContent = `${Math.round(width)} × ${Math.round(height)}`;
  label.append(size);

  preview.append(outline, label);
  return preview;
}

export function withFrameDraw(board: PlaitBoard): PlaitBoard {
  const { pointerDown, pointerMove, globalPointerUp, touchStart } = board;
  let drawing: Drawing | null = null;
  let preview: SVGGElement | null = null;

  const isActive = () => PlaitBoard.isPointer(board, FRAME_POINTER) && !PlaitBoard.isReadonly(board);
  const toPoint = ({ x, y }: PointerEvent) => toViewBoxPoint(board, toHostPoint(board, x, y));

  const getPoints = ({ start, end, isWide }: Drawing): [Point, Point] | null => {
    const reach = distanceBetweenPointAndPoint(...start, ...end) * board.viewport.zoom;
    return reach < CLICK_REACH ? null : getFramePoints(start, end, isWide);
  };

  const stopDrawing = () => {
    preview?.remove();
    preview = null;
    drawing = null;
  };

  const addFrame = (points: [Point, Point]) => {
    const id = idCreator();
    insertFrame(board, { id, name: `Frame ${getFrames(board).length + 1}`, points });
    settleFrame(board, id);
    BoardTransforms.updatePointerType(board, PlaitPointerType.selection);
    // Plait draws the frame in a microtask of its own, queued by the insert above.
    queueMicrotask(() => {
      const frame = getFrames(board).find((element) => element.id === id);
      if (frame) editFrameName(frame);
    });
  };

  board.touchStart = (event) => {
    if (isActive()) event.preventDefault();
    else touchStart(event);
  };

  board.pointerDown = (event) => {
    if (!isActive() || !isMainPointer(event)) {
      pointerDown(event);
      return;
    }
    const start = toPoint(event);
    drawing = { start, end: start, isWide: event.shiftKey };
  };

  board.pointerMove = (event) => {
    if (!drawing) {
      pointerMove(event);
      return;
    }
    preview?.remove();
    drawing = { ...drawing, end: toPoint(event), isWide: event.shiftKey };
    const points = getPoints(drawing);
    preview = points && drawPreview(board, points);
    if (preview) PlaitBoard.getElementTopHost(board).append(preview);
  };

  // Also fires when the pointer is released over a toolbar.
  board.globalPointerUp = (event) => {
    if (drawing && isActive()) {
      const { start: [x, y] } = drawing;
      addFrame(getPoints(drawing) ?? [[x, y], [x + CLICK_SIZE[0], y + CLICK_SIZE[1]]]);
    }
    stopDrawing();
    globalPointerUp(event);
  };

  return board;
}

export function withFrameResize(board: PlaitBoard): PlaitBoard {
  return withResize(board, {
    key: 'frame',
    canResize: () => true,
    hitTest: (point) => {
      const [element, ...others] = getSelectedElements(board);
      if (!element || others.length > 0 || !isFrame(element)) return null;
      const rectangle = getFrameRect(element);
      const pointer = RectangleClient.getRectangleByPoints([point, point]);
      const handles = getRectangleResizeHandleRefs(rectangle, RESIZE_HANDLE_DIAMETER / board.viewport.zoom);
      const handleIndex = handles.slice(0, 4).findIndex((handle) => RectangleClient.isHit(pointer, handle.rectangle));
      if (handleIndex === -1) return null;
      const { handle, cursorClass } = handles[handleIndex];
      return { element, rectangle, handle, handleIndex, cursorClass };
    },
    onResize: ({ element, rectangle, handleIndex }, { endPoint, isShift }) => {
      if (!rectangle || handleIndex === undefined) return;
      const oppositeCorner = RectangleClient.getCornerPoints(rectangle)[(handleIndex + 2) % 4];
      resizeFrame(board, element.id, getFramePoints(oppositeCorner, endPoint, isShift));
    },
    // Plait has ended the resize by now, and settling belongs to the same undo step.
    afterResize: ({ element }) => PlaitHistoryBoard.withMerging(board, () => settleFrame(board, element.id)),
  });
}
