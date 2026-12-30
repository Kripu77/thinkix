import { useMemo, useState } from 'react';
import type { PlaitBoard, RectangleClient } from '@plait/core';
import { getBoardThemeMode } from '@thinkix/shared';
import { useBoardItems } from '@/features/board/hooks/use-board-items';
import { getFloors, type Floor } from './floors';

const SIDES = ['x', 'y', 'width', 'height'] as const;

function isSameFloor(a: Floor, b: Floor): boolean {
  const hasSameItems = a.items.length === b.items.length && a.items.every((item, index) => item === b.items[index]);
  return hasSameItems && a.level === b.level && SIDES.every((side) => a.area[side] === b.area[side]);
}

export function useFloors(board: PlaitBoard, view: RectangleClient) {
  const items = useBoardItems();
  const theme = getBoardThemeMode(board.theme);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const next = useMemo(() => ({ ...getFloors(board, view), theme }), [board, items, view, theme]);
  const [shown, setShown] = useState({ source: next, scenery: next });

  if (shown.source !== next) {
    const before = shown.scenery.theme === theme ? shown.scenery.floors : [];
    const floors = next.floors.map((floor) => before.find((old) => old.id === floor.id && isSameFloor(old, floor)) ?? floor);
    setShown({ source: next, scenery: { ...next, floors } });
  }
  return shown.scenery;
}
