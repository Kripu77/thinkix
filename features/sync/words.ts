import type { SyncMark, SyncProblem } from '@thinkix/storage';

export const countBoards = (count: number) => `${count} ${count === 1 ? 'board' : 'boards'}`;

export const listNames = (names: string[]) => new Intl.ListFormat('en').format(names.map((name) => `“${name}”`));

const PROBLEMS: Record<SyncProblem, (name: string) => string> = {
  'too-big': (name) => `“${name}” is over 4 MB, so it stays in this browser. Remove or shrink a picture to sync it.`,
  full: (name) => `Your account has no room left, so “${name}” stays in this browser.`,
  invalid: (name) => `Something on “${name}” can’t be synced, so it stays in this browser.`,
  resend: (name) => `“${name}” could not be synced. It is saved in this browser.`,
};

export const describeProblem = (problem: SyncProblem, name: string) => PROBLEMS[problem](name);

export function describeDeletion(mark: SyncMark | undefined, syncAccount: string | undefined): string {
  if (!mark) return 'The board and everything on it will be permanently deleted.';
  if (mark.accountId !== syncAccount) return 'It will be deleted from this browser. The copy in the account stays there.';
  if (navigator.onLine) return 'It will be deleted from every device you sync. This cannot be undone.';
  return 'It will be deleted from your other devices the next time you are online here. This cannot be undone.';
}
