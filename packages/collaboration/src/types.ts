// Type aliases, not interfaces: Liveblocks presence must be assignable to its Json index signature.
export type CollaborationUser = {
  id: string;
  name: string;
  color: string;
  avatar?: string;
};

export type Cursor = {
  x: number;
  y: number;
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
