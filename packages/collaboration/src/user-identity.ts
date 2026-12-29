import { createAvatar } from '@dicebear/core';
import * as avataaars from '@dicebear/avataaars';
import { uniqueNamesGenerator, adjectives, animals } from 'unique-names-generator';
import type { CollaborationUser } from './types';

const STORAGE_KEY_USER = 'thinkix:collaboration:user';

// Each is dark enough for a white name on top.
const USER_COLORS = ['#C2410C', '#15803D', '#BE185D', '#0F766E', '#B45309', '#BE123C', '#4D7C0F', '#0E7490'];

function getColor(userId: string): string {
  const sum = [...userId].reduce((total, letter) => total + letter.charCodeAt(0), 0);
  return USER_COLORS[sum % USER_COLORS.length];
}

/** The same picture for the same person everywhere, even after they have left. */
export function getAvatar(userId: string): string {
  return createAvatar(avataaars, { seed: userId, size: 128 }).toDataUri();
}

function createAnonymousUser(): CollaborationUser {
  const id = `anon_${crypto.randomUUID()}`;
  return {
    id,
    name: uniqueNamesGenerator({
      dictionaries: [adjectives, animals],
      separator: ' ',
      style: 'capital',
      seed: id,
    }),
    color: getColor(id),
    avatar: getAvatar(id),
  };
}

export function isUser(value: unknown): value is CollaborationUser {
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
  if (stored) return { ...stored, color: getColor(stored.id) };
  const user = createAnonymousUser();
  setStoredUser(user);
  return user;
}
