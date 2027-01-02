import { useCallback, useRef } from 'react';
import { useVideoStore } from './video-store';

const GAP = 8;
const BARS = { top: 72, bottom: 0 };

type Move = [x: number, y: number];

export function getMoveAway(box: DOMRect, player: DOMRect, area: DOMRect): Move {
  const isClear =
    box.right <= player.left || box.left >= player.right || box.bottom <= player.top || box.top >= player.bottom;
  if (isClear) return [0, 0];

  const moves: Move[] = [
    [0, player.top - GAP - box.bottom],
    [0, player.bottom + GAP - box.top],
    [player.left - GAP - box.right, 0],
    [player.right + GAP - box.left, 0],
  ];
  const fits = ([x, y]: Move) =>
    box.left + x >= area.left && box.right + x <= area.right && box.top + y >= area.top && box.bottom + y <= area.bottom;
  const [nearest = [0, 0]] = moves.filter(fits).sort((one, other) => Math.hypot(...one) - Math.hypot(...other));
  return nearest;
}

function measureUnmoved(box: HTMLElement): DOMRect {
  const [x = 0, y = 0] = getComputedStyle(box).translate.split(' ').map((offset) => Number.parseFloat(offset) || 0);
  const shown = box.getBoundingClientRect();
  return new DOMRect(shown.x - x, shown.y - y, shown.width, shown.height);
}

function getFreeArea(player: HTMLElement, { top, bottom }: typeof BARS): DOMRect {
  const { x, y, width, height } = player.closest('main')!.getBoundingClientRect();
  return new DOMRect(x, y + top, width, height - top - bottom);
}

export function useClearOfPlayer(bars = BARS) {
  const player = useVideoStore((store) => store.player);
  const nextFrame = useRef(0);

  return useCallback(
    (content: HTMLElement | null) => {
      if (!content || !player) return;
      const box = content.closest<HTMLElement>('[data-radix-popper-content-wrapper]') ?? content;
      const keepClear = () => {
        const [x, y] = getMoveAway(measureUnmoved(box), player.getBoundingClientRect(), getFreeArea(player, bars));
        box.style.translate = `${Math.round(x)}px ${Math.round(y)}px`;
        nextFrame.current = requestAnimationFrame(keepClear);
      };
      keepClear();
      return () => {
        cancelAnimationFrame(nextFrame.current);
        box.style.translate = '';
      };
    },
    [player, bars],
  );
}
