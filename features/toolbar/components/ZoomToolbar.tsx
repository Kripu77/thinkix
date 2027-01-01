'use client';

import { useState } from 'react';
import { useBoard } from '@plait-board/react-board';
import { BoardTransforms, MAX_ZOOM, MIN_ZOOM, type PlaitBoard } from '@plait/core';
import { CornersOutIcon, MinusIcon, NumberCircleOneIcon, PlusIcon } from '@phosphor-icons/react';
import { Button } from '@thinkix/ui';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@thinkix/ui';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { THEME } from '@/shared/constants';
import posthog from 'posthog-js';

const ZOOM_STEP = 0.1;

export function fitToScreen(board: PlaitBoard): void {
  BoardTransforms.fitViewport(board);
  const newZoom = board.viewport?.zoom || 1;
  posthog.capture('zoom_fit_to_screen', { zoom: Math.round(newZoom * 100) });
}

export function ZoomToolbar() {
  const board = useBoard();
  const { state } = useBoardState();
  const [isOpen, setIsOpen] = useState(false);

  if (!board || state.isMobile) return null;

  const currentZoom = board.viewport?.zoom || 1;
  const zoomPercentage = Math.round(currentZoom * 100);

  const changeZoom = (action: 'zoom_in' | 'zoom_out') => {
    const step = action === 'zoom_in' ? ZOOM_STEP : -ZOOM_STEP;
    const newZoom = Math.min(Math.max(currentZoom + step, MIN_ZOOM), MAX_ZOOM);
    BoardTransforms.updateZoom(board, newZoom);
    posthog.capture('zoom_changed', {
      action,
      previous_zoom: currentZoom,
      new_zoom: newZoom,
      zoom_percentage: Math.round(newZoom * 100),
    });
  };

  const handleFitToScreen = () => {
    fitToScreen(board);
    setIsOpen(false);
  };

  const handleResetZoom = () => {
    BoardTransforms.updateZoom(board, 1);
    setIsOpen(false);
    posthog.capture('zoom_reset', { previous_zoom: currentZoom });
  };

  return (
    <div
      data-testid="zoom-toolbar"
      className={THEME.control.container}
    >
      <Button
        variant="ghost"
        size="icon"
        className={THEME.control.button}
        onClick={() => changeZoom('zoom_out')}
        disabled={currentZoom <= MIN_ZOOM}
        title="Zoom out"
        aria-label="Zoom out"
      >
        <MinusIcon className={THEME.control.icon} />
      </Button>

      <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            className="h-9 min-w-12 px-1.5 text-xs tabular-nums"
            title="Zoom options"
          >
            {zoomPercentage}%
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" side="top">
          <DropdownMenuItem onClick={handleFitToScreen}>
            <CornersOutIcon />
            Fit to screen
          </DropdownMenuItem>
          <DropdownMenuItem onClick={handleResetZoom}>
            <NumberCircleOneIcon />
            100%
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Button
        variant="ghost"
        size="icon"
        className={THEME.control.button}
        onClick={() => changeZoom('zoom_in')}
        disabled={currentZoom >= MAX_ZOOM}
        title="Zoom in"
        aria-label="Zoom in"
      >
        <PlusIcon className={THEME.control.icon} />
      </Button>
    </div>
  );
}
