'use client';

import { useEffect } from 'react';
import { useBoard } from '@plait-board/react-board';
import { CaretUpIcon } from '@phosphor-icons/react';
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuTrigger, cn } from '@thinkix/ui';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { THEME } from '@/shared/constants';
import { CANVAS_MODE_LABELS } from '../constants';
import { refreshGrid } from '../grid-plugin';
import { useGridConfig } from '../hooks/use-grid-config';
import { CanvasModePanel } from './CanvasModePanel';
import { GRID_TYPE_PREVIEWS } from './grid-type-previews';

export function GridToolbar() {
  const board = useBoard();
  const { state } = useBoardState();
  const gridConfig = useGridConfig();
  const { type } = gridConfig.config;

  // Mounting a board fires no change event, so the first draw has to be requested.
  useEffect(() => refreshGrid(board), [board]);

  if (state.isMobile) return null;

  return (
    <div
      data-testid="canvas-mode-toolbar"
      className={cn(
        THEME.control.container,
        'absolute right-4 bottom-4 @max-[1100px]:bottom-18',
      )}
    >
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="h-9 gap-1.5 rounded-md px-2 text-xs"
            title="Canvas mode"
            data-testid="canvas-mode-trigger"
          >
            <span className="size-5">{GRID_TYPE_PREVIEWS[type]}</span>
            <span>{CANVAS_MODE_LABELS[type]}</span>
            <CaretUpIcon className="size-3.5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" side="top">
          <CanvasModePanel {...gridConfig} />
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
