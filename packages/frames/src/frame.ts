export type Point = [number, number];

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const FRAME_TYPE = 'frame';

/** Any top-level element of a board. */
export interface BoardItem {
  id: string;
  type?: string;
  /** May name a frame that no longer exists, which means none. Left in place so that undo restores it. */
  frameId?: string;
}

export interface Frame extends BoardItem {
  type: typeof FRAME_TYPE;
  name: string;
  /** Fractional index. Ties are broken by id. */
  order: string;
  /** Two opposite corners, in either order. */
  points: [Point, Point];
}

function isPoint(value: unknown): value is Point {
  return Array.isArray(value) && value.length === 2 && value.every(Number.isFinite);
}

/** Checks every field, because people in a room can write anything into the document. */
export function isFrame(value: unknown): value is Frame {
  if (typeof value !== 'object' || value === null) return false;
  const { id, type, name, order, points } = value as Record<string, unknown>;
  const hasText = [id, name, order].every((field) => typeof field === 'string');
  return type === FRAME_TYPE && hasText && Array.isArray(points) && points.length === 2 && points.every(isPoint);
}

export function getFrameRect({ points: [start, end] }: Frame): Rect {
  return {
    x: Math.min(start[0], end[0]),
    y: Math.min(start[1], end[1]),
    width: Math.abs(end[0] - start[0]),
    height: Math.abs(end[1] - start[1]),
  };
}

/** Moves frames behind everything else. Returns `items` itself when they already are. */
export function framesFirst<T extends BoardItem>(items: T[]): T[] {
  const firstOther = items.findIndex((item) => !isFrame(item));
  const isSorted = firstOther === -1 || !items.slice(firstOther).some(isFrame);
  if (isSorted) return items;
  return [...items.filter(isFrame), ...items.filter((item) => !isFrame(item))];
}
