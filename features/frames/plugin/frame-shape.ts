import { Transforms, type PlaitBoard, type Point } from '@plait/core';
import { getFrameRect, getMembers, type Frame } from '@thinkix/frames';
import { getFitPoints, settleFrame } from '@thinkix/plait-utils';

const RATIO = 16 / 9;
const MIN_WIDTH = 80;
const MIN_HEIGHT = 60;

export function getFramePoints([x, y]: Point, [endX, endY]: Point, isWide: boolean): [Point, Point] {
  const reachX = Math.max(Math.abs(endX - x), MIN_WIDTH);
  const reachY = Math.max(Math.abs(endY - y), MIN_HEIGHT);
  const width = isWide ? Math.max(reachX, reachY * RATIO) : reachX;
  const height = isWide ? width / RATIO : reachY;
  const left = endX < x ? x - width : x;
  const top = endY < y ? y - height : y;
  return [[left, top], [left + width, top + height]];
}

export function resizeFrame(board: PlaitBoard, frameId: string, points: [Point, Point]): void {
  const index = board.children.findIndex(({ id }) => id === frameId);
  if (index === -1) return;
  Transforms.setNode(board, { points }, [index]);
}

export function fitFrame(board: PlaitBoard, frame: Frame): void {
  const members = getMembers(board.children, new Set([frame.id]));
  if (members.length === 0) return;
  resizeFrame(board, frame.id, getFitPoints(board, members));
  settleFrame(board, frame.id);
}

// Grows the short side to 16:9 around the middle, so nothing inside is cut off.
export function widenFrame(board: PlaitBoard, frame: Frame): void {
  const { x, y, width, height } = getFrameRect(frame);
  const newWidth = Math.max(width, height * RATIO);
  const newHeight = newWidth / RATIO;
  const left = x + (width - newWidth) / 2;
  const top = y + (height - newHeight) / 2;
  resizeFrame(board, frame.id, [[left, top], [left + newWidth, top + newHeight]]);
  settleFrame(board, frame.id);
}
