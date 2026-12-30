import { createHash, randomUUID } from 'node:crypto';
import type { Redis } from '@upstash/redis';
import { detachMissingShapes } from '@thinkix/board-tools/elements/bound-arrows';
import type { BoardElement } from '@thinkix/collaboration';
import { framesFirst } from '@thinkix/plait-utils';
import { redisPrefix } from '../redis';
import type { Author, Place } from './place';
import { AgentRefusal } from './refusal';

const KEPT_SECONDS = 24 * 60 * 60;
const MAX_CHANGE_BYTES = 1_000_000;

interface ItemChange {
  id: string;
  wrote?: string;
  before?: BoardElement;
  previousId?: string;
}

export interface LastChange {
  id: string;
  appName: string;
  at: number;
  addedCount: number;
  changedCount: number;
  removedCount: number;
  items: ItemChange[];
}

const fingerprint = (element: BoardElement) => createHash('sha256').update(JSON.stringify(element)).digest('base64');
const toKey = ({ key }: Place) => `${redisPrefix('agent:last-change')}:${key}`;

export function compare(before: BoardElement[], after: BoardElement[]): ItemChange[] {
  const written = new Map(after.map((element) => [element.id, element]));
  const known = new Set(before.map(({ id }) => id));
  const touched = before.flatMap((element, index): ItemChange[] => {
    const next = written.get(element.id);
    if (!next) return [{ id: element.id, before: element, previousId: before[index - 1]?.id }];
    if (JSON.stringify(next) === JSON.stringify(element)) return [];
    return [{ id: element.id, before: element, wrote: fingerprint(next) }];
  });
  const added = after.filter(({ id }) => !known.has(id));
  return [...touched, ...added.map((element) => ({ id: element.id, wrote: fingerprint(element) }))];
}

const store = (redis: Redis, place: Place, change: LastChange) =>
  redis.set(toKey(place), change, { ex: KEPT_SECONDS - Math.floor((Date.now() - change.at) / 1000) });

export async function keepChange(redis: Redis, place: Place, author: Author, items: ItemChange[]): Promise<LastChange> {
  const count = (matches: (item: ItemChange) => boolean) => items.filter(matches).length;
  const change: LastChange = {
    id: randomUUID(),
    appName: author.appName,
    at: Date.now(),
    addedCount: count(({ before }) => !before),
    changedCount: count(({ before, wrote }) => Boolean(before && wrote)),
    removedCount: count(({ wrote }) => !wrote),
    items,
  };
  if (Buffer.byteLength(JSON.stringify(change)) > MAX_CHANGE_BYTES) {
    throw new AgentRefusal('This change is too big to undo later, so nothing was saved. Do it in smaller parts.', 413);
  }
  await store(redis, place, change);
  return change;
}

export const readChange = (redis: Redis, place: Place) => redis.get<LastChange>(toKey(place));
export const dropChange = (redis: Redis, place: Place) => redis.del(toKey(place));
export const putBackChange = (redis: Redis, place: Place, change: LastChange | null) =>
  change ? store(redis, place, change) : dropChange(redis, place);

export function revert(current: BoardElement[], { items }: LastChange) {
  const changes = new Map(items.map((item) => [item.id, item]));
  const present = new Map(current.map((element) => [element.id, element]));
  const canRevert = ({ id, wrote }: ItemChange) => {
    const element = present.get(id);
    return wrote ? Boolean(element) && fingerprint(element!) === wrote : !element;
  };
  const reverted = new Set(items.filter(canRevert).map(({ id }) => id));

  const elements = current.flatMap((element) => (reverted.has(element.id) ? (changes.get(element.id)!.before ?? []) : element));
  for (const { id, wrote, before, previousId } of items) {
    if (wrote || !before || !reverted.has(id)) continue;
    elements.splice(elements.findIndex((element) => element.id === previousId) + 1, 0, before);
  }

  return {
    elements: framesFirst(detachMissingShapes(elements)) as BoardElement[],
    skippedCount: items.length - reverted.size,
  };
}
