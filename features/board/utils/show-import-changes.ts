import { toast } from '@thinkix/ui';

const READING_MS = 10_000;

export function showImportChanges(changes: string[]): void {
  if (changes.length === 0) return;
  const [first, ...others] = changes;
  if (others.length === 0) toast(first, { duration: READING_MS });
  else toast('A few things changed on the way in', { description: `${changes.join('. ')}.`, duration: READING_MS });
}
