import type { LastChange } from './agents-store';

const listWords = new Intl.ListFormat('en');
const countItems = (count: number) => `${count} ${count === 1 ? 'item' : 'items'}`;

export function describeChange({ addedCount, changedCount, removedCount }: LastChange): string {
  const counts = [
    { count: addedCount, verb: 'added' },
    { count: changedCount, verb: 'changed' },
    { count: removedCount, verb: 'deleted' },
  ].filter(({ count }) => count > 0);
  return listWords.format(counts.map(({ count, verb }, index) => `${index === 0 ? countItems(count) : count} ${verb}`));
}

export const describeUndo = (skippedCount: number) =>
  skippedCount > 0 ? `${countItems(skippedCount)} stayed, because someone changed them since.` : undefined;

export const describeDay = (day: string) =>
  new Date(day).toLocaleDateString('en-AU', { day: 'numeric', month: 'long' });
