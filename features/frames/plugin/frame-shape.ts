import { RectangleClient, type PlaitBoard, type Point } from '@plait/core';
import { getFitPoints, getFrameRect, getMembers, settleFrame, updateElement, type Frame } from '@thinkix/plait-utils';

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

export function fitFrame(board: PlaitBoard, frame: Frame): void {
  const members = getMembers(board.children, [frame]);
  if (members.length === 0) return;
  updateElement(board, frame.id, { points: getFitPoints(board, members) });
  settleFrame(board, frame.id);
}

export function widenFrame(board: PlaitBoard, frame: Frame): void {
  const rect = getFrameRect(frame);
  const newWidth = Math.max(rect.width, rect.height * RATIO);
  const wide = RectangleClient.getRectangleByCenterPoint(RectangleClient.getCenterPoint(rect), newWidth, newWidth / RATIO);
  updateElement(board, frame.id, { points: RectangleClient.getPoints(wide) });
  settleFrame(board, frame.id);
}
