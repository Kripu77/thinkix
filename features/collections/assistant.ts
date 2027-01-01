import type { CollectionsSource } from '@thinkix/board-tools/folders/places';

export const assistantCollections = (questionId?: string): CollectionsSource => ({
  read: async () => (await import('@thinkix/storage/collections')).readCollections(),
  change: async (words, apply) => (await import('./change')).change(words, apply, questionId),
});
