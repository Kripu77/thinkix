import { PlaitBoard, getRectangleByElements } from '@plait/core';
import { fitCamera, getFrameRect, isFrame, type Camera, type Rect } from '@thinkix/frames';
import { glideTo, moveTo } from '@/features/board/utils/camera';
import { surroundOnTheWay, useSurroundStore } from './surround-store';

const TALK_GLIDE_MS = 720;
const PULL_BACK = 0.22;
const BOARD_PADDING = 48;
/** The bar never fades on touch, so there it gets its own strip. */
const BAR_HEIGHT = 72;
/** Hides the frame's outline, which only helps while editing. */
const OUTLINE = 3;

export const isTouchFirst = () => matchMedia('(hover: none)').matches;

function getView(board: PlaitBoard, frameId: string | null): { camera: Camera; hole: Rect | null } | null {
  const { width, height } = PlaitBoard.getBoardContainer(board).getBoundingClientRect();
  if (frameId === null) {
    if (board.children.length === 0) return null;
    const content = getRectangleByElements(board, board.children, true);
    return { camera: fitCamera(content, { width, height: height - BAR_HEIGHT }, BOARD_PADDING), hole: null };
  }

  const frame = board.children.find(({ id }) => id === frameId);
  if (!isFrame(frame)) return null;
  const rect = getFrameRect(frame);
  return {
    camera: fitCamera(rect, { width, height: isTouchFirst() ? height - BAR_HEIGHT : height }, 0),
    hole: {
      x: rect.x + OUTLINE,
      y: rect.y + OUTLINE,
      width: Math.max(rect.width - OUTLINE * 2, 0),
      height: Math.max(rect.height - OUTLINE * 2, 0),
    },
  };
}

/** Moves the view to a frame, or to the whole board for null, as in a talk. Returns a function that stops it. */
export function showFrame(board: PlaitBoard, frameId: string | null): () => void {
  const view = getView(board, frameId);
  if (!view) return () => {};
  return glideTo(board, view.camera, TALK_GLIDE_MS, { pullBack: PULL_BACK, onStep: surroundOnTheWay(view.hole) });
}

/** The same without the glide, for a screen or a frame that changed its shape. */
export function refitFrame(board: PlaitBoard, frameId: string | null): void {
  const view = getView(board, frameId);
  if (!view) return;
  moveTo(board, view.camera);
  useSurroundStore.setState({ hole: view.hole, opacity: view.hole ? 1 : 0 });
}
