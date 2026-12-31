import type { Point, RectangleClient } from '@plait/core';
import { GROUP_HEADER, GROUP_INSET, GROUP_PADDING, type GraphBox } from './graph-layout';
import type { Size } from './shapes';

const GAP = 24;
const STACK_GAP = 12;
const MAX_STRETCH = 480;

function countColumns(count: number, isSlideOfCards: boolean): number {
  if (count === 4 && isSlideOfCards) return 2;
  if (count <= 4) return count;
  return [5, 6, 9].includes(count) ? 3 : 4;
}

const largest = (sizes: Size[]): Size => ({
  width: Math.max(0, ...sizes.map(({ width }) => width)),
  height: Math.max(0, ...sizes.map(({ height }) => height)),
});

export function layoutGrid(boxes: GraphBox[], [left, top]: Point, room?: Size) {
  const childrenOf = Map.groupBy(boxes, ({ parentId }) => parentId);
  const rects = new Map<string, RectangleClient>();

  const getRowSizes = (inside: GraphBox[]): Size[] => {
    const even = largest(inside.filter(({ id }) => !childrenOf.has(id)).map(({ size }) => size));
    return inside.map((box) => (childrenOf.has(box.id) ? getSize(box) : even));
  };

  const getSize = ({ id, size }: GraphBox): Size => {
    const inside = childrenOf.get(id);
    if (!inside) return size;
    const rows = getRowSizes(inside);
    return {
      width: Math.max(size.width + GROUP_INSET * 2, largest(rows).width + GROUP_PADDING * 2),
      height: rows.reduce((sum, { height }) => sum + height + STACK_GAP, GROUP_HEADER + GROUP_PADDING - STACK_GAP),
    };
  };

  const place = (box: GraphBox, rect: RectangleClient) => {
    rects.set(box.id, rect);
    const inside = childrenOf.get(box.id) ?? [];
    const rows = getRowSizes(inside);
    inside.forEach((child, index) => {
      const above = rows.slice(0, index).reduce((sum, { height }) => sum + height + STACK_GAP, GROUP_HEADER);
      const width = rect.width - GROUP_PADDING * 2;
      place(child, { x: rect.x + GROUP_PADDING, y: rect.y + above, width, height: rows[index].height });
    });
  };

  const items = childrenOf.get(undefined) ?? [];
  if (items.length === 0) return { rects, width: 0, height: 0 };

  const columns = countColumns(items.length, Boolean(room) && childrenOf.size === 1);
  const rowCount = Math.ceil(items.length / columns);
  const natural = largest(items.map(getSize));
  const share = (space: number, count: number) => Math.floor((space + GAP) / count) - GAP;
  const width = Math.max(natural.width, room ? Math.min(share(room.width, columns), MAX_STRETCH) : 0);
  const height = Math.max(natural.height, room ? Math.min(share(room.height, rowCount), width) : 0);
  items.forEach((item, index) => {
    const x = left + (index % columns) * (width + GAP);
    const y = top + Math.floor(index / columns) * (height + GAP);
    place(item, { x, y, width, height });
  });
  return { rects, width: columns * (width + GAP) - GAP, height: rowCount * (height + GAP) - GAP };
}
