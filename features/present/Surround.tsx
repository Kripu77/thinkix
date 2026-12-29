import { useEffect } from 'react';
import { useBoard } from '@plait-board/react-board';
import { PlaitBoard, getViewBox } from '@plait/core';
import { observeBoardGeometry } from '@thinkix/collaboration';
import { getBoardFillColors, getBoardThemeMode } from '@thinkix/shared';
import { prefersStill } from '@/features/board/utils/camera';
import { useSurroundStore } from './surround-store';

const FADE_MS = 150;

/** Covers the board around the frame on show. It sits in the scroll area, so it moves in the same paint as the board. */
export function Surround() {
  const board = useBoard();

  useEffect(() => {
    const layer = document.createElement('div');
    // Above the comment pins, which are at 30.
    layer.className = 'pointer-events-none relative z-40 h-0';
    const hole = document.createElement('div');
    hole.className = 'absolute shadow-[0_0_0_200vmax_currentcolor]';
    hole.dataset.testid = 'surround';
    layer.append(hole);

    const place = () => {
      const { hole: rect, opacity } = useSurroundStore.getState();
      hole.style.visibility = rect && opacity > 0 ? 'visible' : 'hidden';
      if (!rect) return;
      const { x, y } = getViewBox(board);
      const { zoom } = board.viewport;
      Object.assign(hole.style, {
        left: `${(rect.x - x) * zoom}px`,
        top: `${(rect.y - y) * zoom}px`,
        width: `${rect.width * zoom}px`,
        height: `${rect.height * zoom}px`,
        opacity,
        color: getBoardFillColors(getBoardThemeMode(board.theme)).surface,
      });
    };

    PlaitBoard.getViewportContainer(board).prepend(layer);
    place();
    const stopWatching = useSurroundStore.subscribe((surround, before) => {
      place();
      if (surround.hole || before.opacity === 0 || prefersStill()) return;
      const visibility = 'visible';
      hole.animate([{ opacity: before.opacity, visibility }, { opacity: 0, visibility }], FADE_MS);
    });
    const stopObserving = observeBoardGeometry(board, place);
    return () => {
      stopWatching();
      stopObserving();
      layer.remove();
      useSurroundStore.setState({ hole: null, opacity: 0 });
    };
  }, [board]);

  return null;
}
