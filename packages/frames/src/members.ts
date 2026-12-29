import { getFrameRect, isFrame, type BoardItem, type Frame, type Rect } from './frame';

export function getMembers<T extends BoardItem>(items: readonly T[], frameIds: ReadonlySet<string>): T[] {
  return items.filter((item) => item.frameId !== undefined && frameIds.has(item.frameId) && !isFrame(item));
}

/** The frame that holds the centre of `rect`, the smallest when they overlap. A frame never goes in a frame. */
export function findFrameFor(item: BoardItem, rect: Rect, frames: readonly Frame[]): Frame | undefined {
  if (isFrame(item)) return undefined;
  const centerX = rect.x + rect.width / 2;
  const centerY = rect.y + rect.height / 2;
  const holding = frames.filter((frame) => {
    const { x, y, width, height } = getFrameRect(frame);
    return centerX >= x && centerX <= x + width && centerY >= y && centerY <= y + height;
  });
  return holding.sort((a, b) => getArea(a) - getArea(b))[0];
}

function getArea(frame: Frame): number {
  const { width, height } = getFrameRect(frame);
  return width * height;
}
