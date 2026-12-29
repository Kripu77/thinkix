import { Transforms, getRectangleByElements, type PlaitBoard, type Point } from '@plait/core';
import { FRAME_TYPE, getFrameRect, getMembers, placeFrame, type Frame } from '@thinkix/frames';
import { getFrames, settleFrame } from './frame-members';

const RATIO = 16 / 9;
const MIN_WIDTH = 80;
const MIN_HEIGHT = 60;
const FIT_PADDING = 40;

/** The corners of a frame that has `fixed` as one corner and reaches towards `end`. */
export function getFramePoints([x, y]: Point, [endX, endY]: Point, isWide: boolean): [Point, Point] {
  const reachX = Math.max(Math.abs(endX - x), MIN_WIDTH);
  const reachY = Math.max(Math.abs(endY - y), MIN_HEIGHT);
  const width = isWide ? Math.max(reachX, reachY * RATIO) : reachX;
  const height = isWide ? width / RATIO : reachY;
  const left = endX < x ? x - width : x;
  const top = endY < y ? y - height : y;
  return [[left, top], [left + width, top + height]];
}

/** Adds a frame above the other frames, last in the order. */
export function insertFrame(board: PlaitBoard, fields: Pick<Frame, 'id' | 'name' | 'points'>): void {
  const frames = getFrames(board);
  const orders = placeFrame(frames, fields.id, frames.length);
  board.children.forEach(({ id }, index) => {
    const order = orders.get(id);
    if (order) Transforms.setNode(board, { order }, [index]);
  });
  const frame: Frame = { ...fields, type: FRAME_TYPE, order: orders.get(fields.id) ?? '' };
  Transforms.insertNode(board, frame, [frames.length]);
}

export function resizeFrame(board: PlaitBoard, frameId: string, points: [Point, Point]): void {
  const index = board.children.findIndex(({ id }) => id === frameId);
  if (index === -1) return;
  Transforms.setNode(board, { points }, [index]);
}

export function fitFrame(board: PlaitBoard, frame: Frame): void {
  const members = getMembers(board.children, new Set([frame.id]));
  if (members.length === 0) return;
  const { x, y, width, height } = getRectangleByElements(board, members, true);
  resizeFrame(board, frame.id, [
    [x - FIT_PADDING, y - FIT_PADDING],
    [x + width + FIT_PADDING, y + height + FIT_PADDING],
  ]);
  settleFrame(board, frame.id);
}

/** Grows the short side to 16:9 around the middle, so nothing inside is cut off. */
export function widenFrame(board: PlaitBoard, frame: Frame): void {
  const { x, y, width, height } = getFrameRect(frame);
  const newWidth = Math.max(width, height * RATIO);
  const newHeight = newWidth / RATIO;
  const left = x + (width - newWidth) / 2;
  const top = y + (height - newHeight) / 2;
  resizeFrame(board, frame.id, [[left, top], [left + newWidth, top + newHeight]]);
  settleFrame(board, frame.id);
}
