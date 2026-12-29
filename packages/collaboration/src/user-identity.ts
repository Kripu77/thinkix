import { uniqueNamesGenerator, adjectives, animals } from 'unique-names-generator';
import type { CollaborationUser } from './types';

const STORAGE_KEY_NAME = 'thinkix:collaboration:name';
// Earlier versions kept an id here that everyone in a room could see.
const STORAGE_KEY_OLD_USER = 'thinkix:collaboration:user';
const STORAGE_KEY_OLD_SECRET = 'thinkix:collaboration:secret';

// Each is dark enough for a white name on top.
const USER_COLORS = ['#C2410C', '#15803D', '#BE185D', '#0F766E', '#B45309', '#BE123C', '#4D7C0F', '#0E7490'];

export function getColor(userId = ''): string {
  const sum = [...userId].reduce((total, letter) => total + letter.charCodeAt(0), 0);
  return USER_COLORS[sum % USER_COLORS.length];
}

const isName = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;

/** A person in the room under the id the server gave them. Null until they have sent a usable name. */
export function toUser(id: string | undefined, name: unknown): CollaborationUser | null {
  return id && isName(name) ? { id, name, color: getColor(id) } : null;
}

function readOldName(): unknown {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY_OLD_USER) ?? 'null')?.name;
  } catch {
    return undefined;
  }
}

export function storeName(name: string): void {
  try {
    localStorage.setItem(STORAGE_KEY_NAME, name);
  } catch {
    return;
  }
}

function createName(): string {
  return uniqueNamesGenerator({ dictionaries: [adjectives, animals], separator: ' ', style: 'capital' });
}

export function getOrCreateName(): string {
  try {
    const name = [localStorage.getItem(STORAGE_KEY_NAME), readOldName()].find(isName) ?? createName();
    storeName(name);
    localStorage.removeItem(STORAGE_KEY_OLD_USER);
    localStorage.removeItem(STORAGE_KEY_OLD_SECRET);
    return name;
  } catch {
    return createName();
  }
}
