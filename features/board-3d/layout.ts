import { RectangleClient } from '@plait/core';
import { getFrameRect } from '@thinkix/plait-utils';
import { Vector3 } from 'three';
import { BLOCK_HEIGHT } from './solids';
import type { Floor } from './floors';

const FIRST_LIFT = 24;
const LEVEL_GAP = BLOCK_HEIGHT + 8;
const MIN_STACK_GAP = 160;
const STACK_GAP_RATIO = 0.7;

export type Offsets = ReadonlyMap<string, Vector3>;

export function getSpread(floors: readonly Floor[]): Offsets {
  const getLift = (level: number) => (level === 0 ? 0 : FIRST_LIFT + (level - 1) * LEVEL_GAP);
  return new Map(floors.map(({ id, level }) => [id, new Vector3(0, 0, getLift(level))]));
}

export function getStack(floors: readonly Floor[]): Offsets {
  const framed = floors.flatMap(({ id, frame }) => (frame ? [{ id, rect: getFrameRect(frame) }] : []));
  if (framed.length < 2) return getSpread(floors);
  const [middleX, middleY] = RectangleClient.getCenterPoint(
    RectangleClient.getBoundingRectangle(framed.map(({ rect }) => rect)),
  );
  const gap = Math.max(MIN_STACK_GAP, STACK_GAP_RATIO * Math.max(...framed.map(({ rect }) => rect.height)));
  const stacked = framed.map(({ id, rect }, index): [string, Vector3] => {
    const [x, y] = RectangleClient.getCenterPoint(rect);
    return [id, new Vector3(middleX - x, middleY - y, (framed.length - index) * gap)];
  });
  return new Map([...getSpread(floors), ...stacked]);
}

export function mixOffsets(from: Offsets, to: Offsets, progress: number): Offsets {
  return new Map([...from].map(([id, offset]) => [id, offset.clone().lerp(to.get(id) ?? offset, progress)]));
}

export function getCorners(floors: readonly Floor[], offsets: Offsets): Vector3[] {
  const shown = floors.filter(({ items }) => items.length > 0);
  return shown.flatMap(({ id, content: { x, y, width, height } }) => {
    const { x: shiftX, y: shiftY, z } = offsets.get(id)!;
    return [x, x + width].flatMap((left) =>
      [y, y + height].flatMap((top) =>
        [z, z + BLOCK_HEIGHT].map((rise) => new Vector3(left + shiftX, rise, top + shiftY)),
      ),
    );
  });
}
