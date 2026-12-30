import { pluralize } from '@thinkix/board-tools/commands/command';
import type { LastChange } from './agents-store';

const listWords = new Intl.ListFormat('en');

export function describeChange({ addedCount, changedCount, removedCount }: LastChange): string {
  const counts = [
    { count: addedCount, verb: 'added' },
    { count: changedCount, verb: 'changed' },
    { count: removedCount, verb: 'deleted' },
  ].filter(({ count }) => count > 0);
  return listWords.format(counts.map(({ count, verb }, index) => `${index === 0 ? pluralize(count, 'item') : count} ${verb}`));
}

export const describeUndo = (skippedCount: number) =>
  skippedCount > 0 ? `${pluralize(skippedCount, 'item')} stayed, because someone changed them since.` : undefined;
