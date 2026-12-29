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
import { isPoint, isRecord } from '@thinkix/shared';
import { generateKeyBetween, generateNKeysBetween } from 'fractional-indexing';

export const FRAME_TYPE = 'frame';
const FIT_PADDING = 40;

export interface Frame extends PlaitElement {
  type: typeof FRAME_TYPE;
  name: string;
  order: string;
  points: [Point, Point];
}

// People in a room can write anything into the document.
export function isFrame(value: unknown): value is Frame {
  if (!isRecord(value)) return false;
  const { id, type, name, order, points } = value;
  const hasText = [id, name, order].every((field) => typeof field === 'string');
  return type === FRAME_TYPE && hasText && Array.isArray(points) && points.length === 2 && points.every(isPoint);
}

export const getFrames = (board: PlaitBoard): Frame[] => board.children.filter(isFrame);

export const getFrameRect = ({ points }: Frame): RectangleClient => RectangleClient.getRectangleByPoints(points);

export function framesFirst(items: PlaitElement[]): PlaitElement[] {
  const firstOther = items.findIndex((item) => !isFrame(item));
  const isSorted = firstOther === -1 || !items.slice(firstOther).some(isFrame);
  if (isSorted) return items;
  return [...items.filter(isFrame), ...items.filter((item) => !isFrame(item))];
}

export function updateElement(board: PlaitBoard, elementId: string, fields: Partial<PlaitElement>): void {
  const index = board.children.findIndex(({ id }) => id === elementId);
  if (index !== -1) Transforms.setNode(board, fields, [index]);
}

export function getMembers(items: readonly PlaitElement[], frames: readonly PlaitElement[]): PlaitElement[] {
  const frameIds = new Set(frames.filter(isFrame).map(({ id }) => id));
  return items.filter((item) => frameIds.has(item.frameId) && !isFrame(item));
}

export function getItemRect(board: PlaitBoard, item: PlaitElement): RectangleClient {
  return (
    board.getRectangle(getHighestGroup(board, item) ?? item) ?? RectangleClient.getRectangleByPoints(item.points ?? [])
  );
}

function holdsCenter(frame: Frame, rect: RectangleClient): boolean {
  const { x, y, width, height } = getFrameRect(frame);
  const [centerX, centerY] = RectangleClient.getCenterPoint(rect);
  return centerX >= x && centerX <= x + width && centerY >= y && centerY <= y + height;
}

function getArea(frame: Frame): number {
  const { width, height } = getFrameRect(frame);
  return width * height;
}

export function findFrameFor(item: PlaitElement, rect: RectangleClient, frames: readonly Frame[]): Frame | undefined {
  if (isFrame(item)) return undefined;
  return frames.filter((frame) => holdsCenter(frame, rect)).sort((a, b) => getArea(a) - getArea(b))[0];
}

export function settleFrame(board: PlaitBoard, frameId: string): void {
  const frames = getFrames(board);
  const frame = frames.find(({ id }) => id === frameId);
  if (!frame) return;
  const others = new Set(frames.filter(({ id }) => id !== frameId).map(({ id }) => id));
  for (const item of board.children) {
    if (isFrame(item) || PlaitGroupElement.isGroup(item) || others.has(item.frameId)) continue;
    const isInside = holdsCenter(frame, getItemRect(board, item));
    const isMember = item.frameId === frameId;
    if (isInside !== isMember) updateElement(board, item.id, { frameId: isInside ? frameId : undefined });
  }
}

function compareText(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function sortFrames(items: readonly PlaitElement[]): Frame[] {
  return items.filter(isFrame).sort((a, b) => compareText(a.order, b.order) || compareText(a.id, b.id));
}

function findOrderBetween(before: Frame | undefined, after: Frame | undefined): string | undefined {
  try {
    const order = generateKeyBetween(before?.order, after?.order);
    const isBetween = (!before || before.order < order) && (!after || order < after.order);
    return isBetween ? order : undefined;
  } catch {
    return undefined;
  }
}

export function moveFrame(board: PlaitBoard, frameId: string, index: number): void {
  const others = sortFrames(board.children).filter(({ id }) => id !== frameId);
  const order = findOrderBetween(others[index - 1], others[index]);
  if (order) {
    updateElement(board, frameId, { order });
    return;
  }
  const ids = others.map(({ id }) => id);
  ids.splice(index, 0, frameId);
  const orders = generateNKeysBetween(null, null, ids.length);
  ids.forEach((id, position) => updateElement(board, id, { order: orders[position] }));
}

export function insertFrame(board: PlaitBoard, fields: Pick<Frame, 'id' | 'name' | 'points'>): void {
  const { length } = getFrames(board);
  Transforms.insertNode(board, { ...fields, type: FRAME_TYPE, order: '' }, [length]);
  moveFrame(board, fields.id, length);
}

export const getPointsAround = (rect: RectangleClient): [Point, Point] =>
  RectangleClient.getPoints(RectangleClient.inflate(rect, FIT_PADDING * 2));

export const getFitPoints = (board: PlaitBoard, items: PlaitElement[]): [Point, Point] =>
  getPointsAround(getRectangleByElements(board, items, true));
