'use client';

import { useReducer } from 'react';
import { useBoard } from '@plait-board/react-board';
import type { BoardBackground } from '@thinkix/shared';
import posthog from 'posthog-js';
import { getGridConfig, setGridConfig } from '../grid-plugin';

export function useGridConfig() {
  const board = useBoard();
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  const config = getGridConfig(board);

  const updateConfig = (change: Partial<BoardBackground>) => {
    setGridConfig(board, change);
    rerender();
  };

  return {
    config,
    onTypeChange: (type: BoardBackground['type']) => {
      posthog.capture('grid_type_changed', { previous_type: config.type, new_type: type });
      updateConfig({ type });
    },
    onDensityChange: (density: BoardBackground['density']) => {
      posthog.capture('grid_spacing_changed', {
        previous_density: config.density,
        new_density: density,
      });
      updateConfig({ density });
    },
    onShowMajorChange: (showMajor: boolean) => {
      posthog.capture('major_grid_toggled', { enabled: showMajor });
      updateConfig({ showMajor });
    },
  };
}
