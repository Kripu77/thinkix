import { uniqueNamesGenerator, adjectives, animals } from 'unique-names-generator';
import type { CollaborationUser } from './types';

const STORAGE_KEY_NAME = 'thinkix:collaboration:name';
const STORAGE_KEY_OLD_USER = 'thinkix:collaboration:user';
const STORAGE_KEY_OLD_SECRET = 'thinkix:collaboration:secret';

const USER_COLORS = ['#C2410C', '#15803D', '#BE185D', '#0F766E', '#B45309', '#BE123C', '#4D7C0F', '#0E7490'];

export const isAgent = (userId = '') => userId.startsWith('agent_');

export function getColor(userId = ''): string {
  const sum = [...userId].reduce((total, letter) => total + letter.charCodeAt(0), 0);
  return USER_COLORS[sum % USER_COLORS.length];
}

const isName = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;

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

const nameKey = (accountName?: string) => (accountName ? `${STORAGE_KEY_NAME}:${accountName}` : STORAGE_KEY_NAME);

export function storeName(name: string, accountName?: string): void {
  try {
    localStorage.setItem(nameKey(accountName), name);
  } catch {
    return;
  }
}

function createName(): string {
  return uniqueNamesGenerator({ dictionaries: [adjectives, animals], separator: ' ', style: 'capital' });
}

function getAccountName(accountName: string): string {
  try {
    return localStorage.getItem(nameKey(accountName)) || accountName;
  } catch {
    return accountName;
  }
}

export function getOrCreateName(accountName?: string): string {
  if (accountName) return getAccountName(accountName);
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
