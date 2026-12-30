import type { LastChange } from './agents-store';

const listWords = new Intl.ListFormat('en');
const countItems = (count: number) => `${count} ${count === 1 ? 'item' : 'items'}`;

export function describeChange({ appName, addedCount, changedCount, removedCount }: LastChange): string {
  const parts = [
    addedCount > 0 && `added ${countItems(addedCount)}`,
    changedCount > 0 && `changed ${countItems(changedCount)}`,
    removedCount > 0 && `deleted ${countItems(removedCount)}`,
  ];
  return `${appName} ${listWords.format(parts.filter((part) => part !== false))}`;
}

export function nameBoards(boards: { name: string }[]): string {
  const names = boards.slice(0, 2).map(({ name }) => name);
  const others = boards.length - names.length;
  return listWords.format(others > 0 ? [...names, `${others} more`] : names);
}

export const describeUndo = (skippedCount: number) =>
  skippedCount > 0 ? `${countItems(skippedCount)} stayed, because someone changed them since.` : undefined;

export const describeDay = (day: string) =>
  new Date(day).toLocaleDateString('en-AU', { day: 'numeric', month: 'long' });
