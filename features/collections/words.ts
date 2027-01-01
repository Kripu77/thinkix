import { COLLECTION_WORDS } from '@thinkix/collections';

const capitalize = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

export const ONE = COLLECTION_WORDS.one;
export const TITLE = capitalize(COLLECTION_WORDS.many);
export const TITLE_ONE = capitalize(ONE);

export { countBoards } from '@/features/sync/words';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function sayTime(time: number, now = Date.now()): string {
  const passed = now - time;
  if (passed < MINUTE) return 'Just now';
  if (passed < HOUR) return `${Math.floor(passed / MINUTE)} min ago`;
  if (passed < 2 * HOUR) return '1 hour ago';
  if (passed < DAY) return `${Math.floor(passed / HOUR)} hours ago`;
  const days = Math.floor(passed / DAY);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return days < 14 ? 'Last week' : `${Math.floor(days / 7)} weeks ago`;
}
