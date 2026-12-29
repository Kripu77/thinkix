import {
  PlaitGroupElement,
  RectangleClient,
  Transforms,
  getHighestGroup,
  getRectangleByElements,
  type PlaitBoard,
  type PlaitElement,
  type Point,
} from '@plait/core';
import { FRAME_TYPE, isFrame, placeFrame, settleMembers, type Frame } from '@thinkix/frames';

const FIT_PADDING = 40;

export const getFrames = (board: PlaitBoard): Frame[] => board.children.filter(isFrame);

/** The place of an item, or of the group it is in, because a group joins and leaves a frame as a whole. */
export function getItemRect(board: PlaitBoard, item: PlaitElement): RectangleClient {
  return (
    board.getRectangle(getHighestGroup(board, item) ?? item) ?? RectangleClient.getRectangleByPoints(item.points ?? [])
  );
}

export function setFrame(board: PlaitBoard, itemId: string, frameId: string | undefined): void {
  const index = board.children.findIndex(({ id }) => id === itemId);
  Transforms.setNode(board, { frameId }, [index]);
}

/** Call it after a frame was drawn or resized. */
export function settleFrame(board: PlaitBoard, frameId: string): void {
  const frame = getFrames(board).find(({ id }) => id === frameId);
  if (!frame) return;
  const items = board.children.filter((item) => !PlaitGroupElement.isGroup(item));
  for (const [id, newFrameId] of settleMembers(frame, items, (item) => getItemRect(board, item))) {
    setFrame(board, id, newFrameId);
  }
}

/** Adds a frame after the others. */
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

/** The corners of a frame around `items`, with room to spare. */
export function getFitPoints(board: PlaitBoard, items: PlaitElement[]): [Point, Point] {
  const { x, y, width, height } = getRectangleByElements(board, items, true);
  return [
    [x - FIT_PADDING, y - FIT_PADDING],
    [x + width + FIT_PADDING, y + height + FIT_PADDING],
  ];
}
