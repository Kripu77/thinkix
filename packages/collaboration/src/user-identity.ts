import { createAvatar } from '@dicebear/core';
import * as avataaars from '@dicebear/avataaars';
import { uniqueNamesGenerator, adjectives, animals } from 'unique-names-generator';
import type { CollaborationUser } from './types';

const STORAGE_KEY_USER = 'thinkix:collaboration:user';

const USER_COLORS = [
  '#E57373', '#81C784', '#64B5F6', '#FFD54F', '#BA68C8', '#4DD0E1', '#F06292',
  '#AED581', '#FF8A65', '#7986CB', '#4DB6AC', '#FFB74D', '#F48FB1', '#80CBC4',
  '#9575CD', '#4FC3F7', '#FFCC80', '#A5D6A7',
];

function createAnonymousUser(): CollaborationUser {
  const uuid = crypto.randomUUID();
  const id = `anon_${uuid}`;
  return {
    id,
    name: uniqueNamesGenerator({
      dictionaries: [adjectives, animals],
      separator: ' ',
      style: 'capital',
      seed: id,
    }),
    color: USER_COLORS[parseInt(uuid.slice(0, 8), 16) % USER_COLORS.length],
    avatar: createAvatar(avataaars, { seed: id, size: 128 }).toDataUri(),
  };
}

function isUser(value: unknown): value is CollaborationUser {
  const user = value as CollaborationUser | null;
  return [user?.id, user?.name, user?.color].every((field) => typeof field === 'string' && field.length > 0);
}

export function setStoredUser(user: CollaborationUser): void {
  try {
    localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(user));
  } catch {
    return;
  }
}

function getStoredUser(): CollaborationUser | null {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY_USER) ?? 'null');
    return isUser(stored) ? stored : null;
  } catch {
    return null;
  }
}

export function getOrCreateUser(): CollaborationUser {
  const stored = getStoredUser();
  if (stored) return stored;
  const user = createAnonymousUser();
  setStoredUser(user);
  return user;
}
