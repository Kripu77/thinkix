import { getFrameRect, isFrame, type BoardItem, type Frame, type Rect } from './frame';

export function getMembers<T extends BoardItem>(items: readonly T[], frameIds: ReadonlySet<string>): T[] {
  return items.filter((item) => item.frameId !== undefined && frameIds.has(item.frameId) && !isFrame(item));
}

export function findFrameFor(item: BoardItem, rect: Rect, frames: readonly Frame[]): Frame | undefined {
  if (isFrame(item)) return undefined;
  return frames.filter((frame) => holdsCenter(frame, rect)).sort((a, b) => getArea(a) - getArea(b))[0];
}

export function settleMembers<T extends BoardItem>(
  frame: Frame,
  items: readonly T[],
  getRect: (item: T) => Rect,
): ReadonlyMap<string, string | undefined> {
  const frameIds = new Set(items.filter(isFrame).map(({ id }) => id));
  const changes = new Map<string, string | undefined>();
  for (const item of items) {
    if (isFrame(item)) continue;
    const isMember = item.frameId === frame.id;
    const isLoose = item.frameId === undefined || !frameIds.has(item.frameId);
    if (!isMember && !isLoose) continue;
    const isInside = holdsCenter(frame, getRect(item));
    if (isInside && !isMember) changes.set(item.id, frame.id);
    if (!isInside && isMember) changes.set(item.id, undefined);
  }
  return changes;
}

function holdsCenter(frame: Frame, rect: Rect): boolean {
  const { x, y, width, height } = getFrameRect(frame);
  const centerX = rect.x + rect.width / 2;
  const centerY = rect.y + rect.height / 2;
  return centerX >= x && centerX <= x + width && centerY >= y && centerY <= y + height;
}

function getArea(frame: Frame): number {
  const { width, height } = getFrameRect(frame);
  return width * height;
}
