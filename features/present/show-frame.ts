import { PlaitBoard, getRectangleByElements, type RectangleClient } from '@plait/core';
import { getFrameRect, isFrame } from '@thinkix/plait-utils';
import { fitCamera, glideTo, moveTo, type Camera } from '@/features/board/utils/camera';
import { surroundOnTheWay, useSurroundStore } from './surround-store';

const TALK_GLIDE_MS = 720;
const PULL_BACK = 0.22;
const BOARD_PADDING = 48;
const BAR_HEIGHT = 72;
const OUTLINE = 3;

function getView(board: PlaitBoard, frameId: string | null): { camera: Camera; hole: RectangleClient | null } | null {
  const { width, height } = PlaitBoard.getBoardContainer(board).getBoundingClientRect();
  const room = { width, height: height - BAR_HEIGHT };
  if (frameId === null) {
    if (board.children.length === 0) return null;
    const content = getRectangleByElements(board, board.children, true);
    return { camera: fitCamera(content, room, BOARD_PADDING), hole: null };
  }

  const frame = board.children.find(({ id }) => id === frameId);
  if (!isFrame(frame)) return null;
  const rect = getFrameRect(frame);
  return {
    camera: fitCamera(rect, room, 0),
    hole: {
      x: rect.x + OUTLINE,
      y: rect.y + OUTLINE,
      width: Math.max(rect.width - OUTLINE * 2, 0),
      height: Math.max(rect.height - OUTLINE * 2, 0),
    },
  };
}

export function showFrame(board: PlaitBoard, frameId: string | null): void {
  const view = getView(board, frameId);
  if (!view) return;
  glideTo(board, view.camera, TALK_GLIDE_MS, { pullBack: PULL_BACK, onStep: surroundOnTheWay(view.hole) });
}

export function refitFrame(board: PlaitBoard, frameId: string | null): void {
  const view = getView(board, frameId);
  if (!view) return;
  moveTo(board, view.camera);
  useSurroundStore.setState({ hole: view.hole, opacity: view.hole ? 1 : 0 });
}
