import { Lock } from '@upstash/lock';
import type { Redis } from '@upstash/redis';
import { RectangleClient, type PlaitBoard, type Point } from '@plait/core';
import type { RunToolOutput } from '@thinkix/board-tools/result-types';
import { walkElements } from '@thinkix/board-tools/element-tree';
import { createServerBoard } from '@thinkix/board-tools/server/board';
import type { BoardElement } from '@thinkix/collaboration';
import type { BoardDoc } from '@thinkix/collaboration/board-doc';
import * as Y from 'yjs';
import { connectRedis, redisPrefix } from '../redis';
import { compare, dropChange, keepChange, putBackChange, readChange, revert } from './last-change';
import type { Author, Place } from './place';
import { AgentRefusal, logFailure, SaveRefused } from './refusal';

const MAX_ELEMENTS = 5000;
const MAX_DELETIONS = 50;
const CHANGED_MEANWHILE = 'Someone just changed the same shapes. Nothing was saved. Read the board again, then try again.';
const LOCK = { lease: 30_000, retry: { attempts: 40, delay: 250 } };

export function requireRedis(): Redis {
  // A command that is sent twice could count or save twice.
  const redis = connectRedis({ retries: 0 });
  if (!redis) throw new AgentRefusal('Agents are not fully set up on this server.', 503);
  return redis;
}

async function withLock<Result>(redis: Redis, { key }: Place, run: () => Promise<Result>): Promise<Result> {
  const lock = new Lock({ redis, id: `${redisPrefix('agent:lock')}:${key}`, ...LOCK });
  if (!(await lock.acquire())) throw new AgentRefusal('Another change to this board is still running. Try again in a few seconds.', 409);
  try {
    return await run();
  } finally {
    await lock.release().catch((error: unknown) => logFailure('unlock', error));
  }
}

export function openBoard(doc: BoardDoc): PlaitBoard {
  return Object.assign(createServerBoard(doc.read()), { theme: doc.theme ?? undefined });
}

async function saveTo(place: Place, doc: BoardDoc, write: () => void): Promise<void> {
  const known = Y.encodeStateVector(doc.ydoc);
  write();
  await place.save(Y.encodeStateAsUpdate(doc.ydoc, known));
}

function checkSize(before: BoardElement[], after: BoardElement[]): void {
  const [countBefore, countAfter] = [before, after].map((elements) => [...walkElements(elements)].length);
  if (countAfter > MAX_ELEMENTS && countAfter > countBefore) {
    throw new AgentRefusal(`A board can hold ${MAX_ELEMENTS} elements, and this would go past that. Nothing was saved.`);
  }
  const kept = new Set([...walkElements(after)].map(({ element }) => element.id));
  const deletedCount = [...walkElements(before)].filter(({ element }) => !kept.has(element.id)).length;
  if (deletedCount > MAX_DELETIONS) {
    throw new AgentRefusal(`This would delete ${deletedCount} elements. One call can delete at most ${MAX_DELETIONS}, so nothing was saved.`);
  }
}

function findMiddle(elements: BoardElement[]): { x: number; y: number } {
  const points = elements.flatMap(({ points = [] }) => points as Point[]);
  const { x, y, width, height } = RectangleClient.getRectangleByPoints(points.length > 0 ? points : [[0, 0]]);
  return { x: x + width / 2, y: y + height / 2 };
}

export type Change = (board: PlaitBoard) => Promise<RunToolOutput>;

export async function changeBoard(place: Place, author: Author, change: Change): Promise<RunToolOutput> {
  const redis = requireRedis();
  return withLock(redis, place, async () => {
    const doc = await place.load();
    const before = doc.read();
    const board = openBoard(doc);
    doc.markShown(before, doc.theme ?? undefined);

    const output = await change(board);
    if (output.isHalfDone) return { ...output, text: `${output.text}\nNothing was saved.` };
    const after = board.children as BoardElement[];
    const items = compare(before, after);
    if (items.length === 0) return output;

    checkSize(before, after);
    const changedMeanwhile = new Set(compare(before, (await place.load()).read()).map(({ id }) => id));
    if (items.some(({ id }) => changedMeanwhile.has(id))) throw new AgentRefusal(CHANGED_MEANWHILE, 409);
    const previous = await readChange(redis, place);
    const { id: changeId, addedCount, changedCount, removedCount } = await keepChange(redis, place, author, items);
    // Browsers need the ids first, or a drawing shows before it plays in.
    await place.announceDrawing(items.filter((item) => !item.before).map(({ id }) => id));
    try {
      await saveTo(place, doc, () => doc.write(after));
    } catch (error) {
      if (error instanceof SaveRefused) await putBackChange(redis, place, previous);
      throw error;
    }

    const touched = new Set(items.map(({ id }) => id));
    const shown = after.filter(({ id }) => touched.has(id));
    const cursor = findMiddle(shown.length > 0 ? shown : before.filter(({ id }) => touched.has(id)));
    await place.announce(author, { changeId, addedCount, changedCount, removedCount, touched: shown.map(({ id }) => id), cursor });
    return output;
  });
}

export const renameBoard = (place: Place, name: string): Promise<void> =>
  withLock(requireRedis(), place, async () => {
    const doc = await place.load();
    await saveTo(place, doc, () => {
      doc.name = name;
    });
  });

export async function undoLastChange(place: Place, changeId: string): Promise<{ skippedCount: number }> {
  const redis = requireRedis();
  return withLock(redis, place, async () => {
    const change = await readChange(redis, place);
    if (change?.id !== changeId) throw new AgentRefusal('This change can no longer be undone.', 404);
    const doc = await place.load();
    doc.markShown(doc.read(), doc.theme ?? undefined);
    const { elements, skippedCount } = revert(doc.shown.elements, change);
    await saveTo(place, doc, () => doc.write(elements));
    await dropChange(redis, place).catch((error: unknown) => logFailure('forget', error));
    return { skippedCount };
  });
}
