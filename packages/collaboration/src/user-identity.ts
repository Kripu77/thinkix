import { uniqueNamesGenerator, adjectives, animals } from 'unique-names-generator';
import type { CollaborationUser } from './types';

const STORAGE_KEY_USER = 'thinkix:collaboration:user';
const STORAGE_KEY_SECRET = 'thinkix:collaboration:secret';
const SECRET = /^[\da-f-]{36}$/;

export interface Identity {
  /** Proves who this browser is to the server. Never shown to the room. */
  secret: string;
  user: CollaborationUser;
}

// Each is dark enough for a white name on top.
const USER_COLORS = ['#C2410C', '#15803D', '#BE185D', '#0F766E', '#B45309', '#BE123C', '#4D7C0F', '#0E7490'];

export function getColor(userId = ''): string {
  const sum = [...userId].reduce((total, letter) => total + letter.charCodeAt(0), 0);
  return USER_COLORS[sum % USER_COLORS.length];
}

// The auth route derives the same id from the secret.
async function toPublicId(secret: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  const hex = Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `anon_${hex}`;
}

function createName(seed: string): string {
  return uniqueNamesGenerator({ dictionaries: [adjectives, animals], separator: ' ', style: 'capital', seed });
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

function getOrCreateSecret(): string {
  const created = crypto.randomUUID();
  try {
    const stored = localStorage.getItem(STORAGE_KEY_SECRET);
    if (stored && SECRET.test(stored)) return stored;
    localStorage.setItem(STORAGE_KEY_SECRET, created);
  } catch {
    return created;
  }
  return created;
}

export async function getOrCreateIdentity(): Promise<Identity> {
  const secret = getOrCreateSecret();
  const id = await toPublicId(secret);
  return { secret, user: { id, name: getStoredUser()?.name ?? createName(id), color: getColor(id) } };
}
