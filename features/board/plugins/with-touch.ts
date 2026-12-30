import {
  BoardTransforms,
  HIT_DISTANCE_BUFFER,
  PlaitBoard,
  PlaitPointerType,
  clearSelectedElement,
  getHitElementByPoint,
  isTouchEvent,
  type PlaitOperation,
  type Point,
} from '@plait/core';
import { BasicShapes } from '@plait/draw';
import { toBoardPoint } from '@thinkix/plait-utils';
import { isPenModeActive } from './add-pen-mode';
import { dropPendingSelection } from './with-board-focus';

const FINGER_REACH = 22;
const HANDLES = '.resize-handle, .rotate-handle, [class^="line-auto-complete"], .selection-rectangle > g';
const AROUND: Point[] = [[0, 1], [0, -1], [1, 0], [-1, 0], [0.7, 0.7], [0.7, -0.7], [-0.7, 0.7], [-0.7, -0.7]];
const TAP_REACH = 14;
const MAX_RINGS = 5;

interface Gesture {
  handleOffset: Point | null;
  isPanning: boolean;
  pointer: PlaitBoard['pointer'];
  lastChange: PlaitOperation[] | undefined;
  redos: PlaitOperation[][];
  watch: AbortController;
}

const gestures = new WeakMap<PlaitBoard, Gesture>();
const pinchedBoards = new WeakSet<PlaitBoard>();

function shiftEvent(event: PointerEvent, offset: Point | null | undefined): PointerEvent {
  if (!offset) return event;
  const [x, y] = offset;
  const shifted: Partial<Record<PropertyKey, number>> = {
    x: event.x + x,
    y: event.y + y,
    clientX: event.clientX + x,
    clientY: event.clientY + y,
  };
  return new Proxy(event, {
    get: (target, key) => {
      const value = shifted[key] ?? Reflect.get(target, key, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

function getHandleOffset(board: PlaitBoard, { x, y }: PointerEvent): Point | null {
  const activeHost = PlaitBoard.getActiveHost(board);
  const box = activeHost.querySelector('.selection-rectangle')?.getBoundingClientRect();
  const isInside = box && x > box.left && x < box.right && y > box.top && y < box.bottom;
  const reach = isInside ? Math.min(FINGER_REACH, box.width / 4, box.height / 4) : FINGER_REACH;

  const [nearest] = [...activeHost.querySelectorAll(HANDLES)]
    .map((handle): Point => {
      const { left, top, width, height } = handle.getBoundingClientRect();
      return [left + width / 2 - x, top + height / 2 - y];
    })
    .sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  return nearest && Math.hypot(...nearest) <= reach ? nearest : null;
}

export function withTouch(board: PlaitBoard): PlaitBoard {
  const { pointerDown, pointerMove, pointerUp, globalPointerUp, touchStart, touchMove } = board;

  const isSelecting = () => PlaitBoard.isPointer(board, PlaitPointerType.selection);

  const endGesture = () => {
    gestures.get(board)?.watch.abort();
    gestures.delete(board);
  };

  const cancelGesture = (event: PointerEvent) => {
    const gesture = gestures.get(board);
    if (!gesture) return;
    const { pointer, lastChange, redos } = gesture;
    endGesture();
    if (!isSelecting()) pointerUp(event);
    globalPointerUp(event);
    if (board.history.undos.at(-1) !== lastChange) {
      board.undo();
      dropPendingSelection(board);
      if (pointer !== PlaitPointerType.selection) clearSelectedElement(board);
      board.history.redos = redos;
    }
    if (board.pointer !== pointer) BoardTransforms.updatePointerType(board, pointer);
  };

  const startGesture = (event: PointerEvent) => {
    endGesture();
    const handleOffset = isSelecting() && !PlaitBoard.hasBeenTextEditing(board) ? getHandleOffset(board, event) : null;
    const watch = new AbortController();
    gestures.set(board, {
      handleOffset,
      isPanning: !handleOffset && (isSelecting() || PlaitBoard.isPointer(board, PlaitPointerType.hand)),
      pointer: board.pointer,
      lastChange: board.history.undos.at(-1),
      redos: board.history.redos,
      watch,
    });
    window.addEventListener('pointercancel', cancelGesture, { signal: watch.signal });
    return handleOffset;
  };

  const getTapOffset = ({ x, y }: PointerEvent): Point | undefined => {
    const isOnElement = ([dx, dy]: Point) =>
      getHitElementByPoint(board, toBoardPoint(board, x + dx, y + dy)) !== undefined;
    const ringWidth = HIT_DISTANCE_BUFFER * 2 * board.viewport.zoom;
    const rings = Math.min(Math.ceil(TAP_REACH / ringWidth), MAX_RINGS);
    const nearby = Array.from({ length: rings }, (_, ring) => ((ring + 1) * TAP_REACH) / rings).flatMap((reach) =>
      AROUND.map(([dx, dy]): Point => [dx * reach, dy * reach]),
    );
    return [[0, 0] as Point, ...nearby].find(isOnElement);
  };

  board.pointerDown = (event) => {
    if (!isTouchEvent(event) || isPenModeActive(board)) {
      pointerDown(event);
      return;
    }
    if (!event.isPrimary) {
      pinchedBoards.add(board);
      cancelGesture(event);
      return;
    }
    pinchedBoards.delete(board);
    const handleOffset = startGesture(event);
    // Plait places text where the pointer last moved, and a finger never hovers.
    if (PlaitBoard.isPointer(board, BasicShapes.text)) pointerMove(event);
    pointerDown(shiftEvent(event, handleOffset));
  };

  board.pointerMove = (event) => {
    const gesture = gestures.get(board);
    if (!isTouchEvent(event)) pointerMove(event);
    else if (gesture) pointerMove(shiftEvent(event, gesture.handleOffset));
  };

  board.pointerUp = (event) => {
    if (!isTouchEvent(event)) pointerUp(event);
    else if (!pinchedBoards.has(board)) pointerUp(isSelecting() ? shiftEvent(event, getTapOffset(event)) : event);
  };

  board.globalPointerUp = (event) => {
    if (isTouchEvent(event)) endGesture();
    globalPointerUp(event);
  };

  board.touchStart = (event) => {
    const gesture = gestures.get(board);
    // Plait would cancel this touch, and with it the double tap.
    if (!gesture?.handleOffset) touchStart(event);
    const { target } = event;
    if (!gesture || !(target instanceof Element)) return;
    // A redrawn element leaves the page, and its touches no longer reach the board.
    const reachBoard = (move: TouchEvent) => {
      if (!target.isConnected) board.touchMove(move);
    };
    target.addEventListener('touchmove', reachBoard as EventListener, { passive: false, signal: gesture.watch.signal });
  };

  board.touchMove = (event) => {
    const gesture = gestures.get(board);
    if (gesture && !gesture.isPanning && event.cancelable) event.preventDefault();
    touchMove(event);
  };

  return board;
}
