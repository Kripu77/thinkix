import { pluralize } from '@thinkix/board-tools/commands/command';
import type { LastChange } from './agents-store';

const listWords = new Intl.ListFormat('en');

export function describeChange({ appName, addedCount, changedCount, removedCount }: LastChange): string {
  const parts = [
    addedCount > 0 && `added ${pluralize(addedCount, 'item')}`,
    changedCount > 0 && `changed ${pluralize(changedCount, 'item')}`,
    removedCount > 0 && `deleted ${pluralize(removedCount, 'item')}`,
  ];
  return `${appName} ${listWords.format(parts.filter((part) => part !== false))}`;
}

export const describeUndo = (skippedCount: number) =>
  skippedCount > 0 ? `${pluralize(skippedCount, 'item')} stayed, because someone changed them since.` : undefined;
