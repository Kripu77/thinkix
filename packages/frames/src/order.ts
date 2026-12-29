import { generateKeyBetween, generateNKeysBetween } from 'fractional-indexing';
import { isFrame, type BoardItem, type Frame } from './frame';

function compareText(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function sortFrames(items: readonly BoardItem[]): Frame[] {
  return items.filter(isFrame).sort((a, b) => compareText(a.order, b.order) || compareText(a.id, b.id));
}

function findOrderBetween(before: Frame | undefined, after: Frame | undefined): string | undefined {
  try {
    const order = generateKeyBetween(before?.order, after?.order);
    // The package accepts some malformed keys, and swaps a reversed pair.
    const isBetween = (!before || before.order < order) && (!after || order < after.order);
    return isBetween ? order : undefined;
  } catch {
    return undefined;
  }
}

export function placeFrame(frames: readonly Frame[], frameId: string, index: number): ReadonlyMap<string, string> {
  const others = sortFrames(frames).filter(({ id }) => id !== frameId);
  const order = findOrderBetween(others[index - 1], others[index]);
  if (order) return new Map([[frameId, order]]);

  const ids = others.map(({ id }) => id);
  ids.splice(index, 0, frameId);
  const orders = generateNKeysBetween(null, null, ids.length);
  return new Map(ids.map((id, position) => [id, orders[position]]));
}
