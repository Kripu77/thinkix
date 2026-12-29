export type CollaborationUser = {
  id: string;
  name: string;
  color: string;
};

export type Cursor = {
  x: number;
  y: number;
};

export type Presenting = {
  /** Null while the whole board is on show. May name a frame that no longer exists. */
  frameId: string | null;
  /** The presenter's clock, in milliseconds. It stays the same while they move between frames. */
  startedAt: number;
};

/** Board x, board y, and the sender's clock in milliseconds. */
export type LaserPoint = [x: number, y: number, time: number];

/** Every field is optional, because older tabs in the room do not send them all. */
export type RoomPresence = {
  name?: string;
  cursor?: Cursor | null;
  presenting?: Presenting | null;
  /** The connection of the presenter whose view this tab follows. */
  following?: number | null;
  /** The last 200ms or so of the trail, since presence only keeps the latest value. Null while the laser is off. */
  laser?: LaserPoint[] | null;
};

export interface BoardElement {
  id: string;
  type?: string;
  [key: string]: unknown;
}

function isValidBoardElement(value: unknown): value is BoardElement {
  if (typeof value !== 'object' || value === null) return false;
  const { id, type } = value as Record<string, unknown>;
  return typeof id === 'string' && id.trim().length > 0 && (type === undefined || typeof type === 'string');
}

export function validateBoardElements(elements: unknown[]): { valid: BoardElement[]; invalid: unknown[] } {
  return {
    valid: elements.filter(isValidBoardElement),
    invalid: elements.filter((element) => !isValidBoardElement(element)),
  };
}
