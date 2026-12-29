'use client';

import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { LayoutIcon } from '@phosphor-icons/react';
import { useBoard } from '@plait-board/react-board';
import { PlaitBoard } from '@plait/core';
import { Button, cn } from '@thinkix/ui';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { useCommentMode } from '@/features/comments';
import { THEME } from '@/shared/constants';
import { followWindowWidth, openTemplates, TEMPLATE_PRELOAD, useTemplateStore } from '../template-store';

function StartFromTemplate({ isGalleryOpen }: { isGalleryOpen: boolean }) {
  const board = useBoard();
  const { board: drawnBoard, state } = useBoardState();
  const { isPlacing } = useCommentMode();
  const isDrawing = isPlacing || !['select', 'hand'].includes(state.activeTool);
  if (board !== drawnBoard || board.children.length > 0 || isDrawing) return null;

  // Inside the board's own scroll area, so that the wheel over the button still moves and zooms the board.
  return createPortal(
    <div className={cn('pointer-events-none sticky bottom-0 left-0 h-0', isGalleryOpen && 'invisible')}>
      <div className="absolute inset-x-0 bottom-[50dvh] grid translate-y-1/2 justify-items-center gap-3">
        <p className="text-sm text-muted-foreground">Pick a tool to draw, or</p>
        <Button
          className={cn(THEME.surface.floating, 'pointer-events-auto h-11 px-4 hover:bg-accent')}
          onClick={(event) => void openTemplates('insert', event.currentTarget)}
          variant="ghost"
          {...TEMPLATE_PRELOAD}
        >
          <LayoutIcon />
          Start from a template
        </Button>
      </div>
    </div>,
    PlaitBoard.getViewportContainer(board),
  );
}

export function Templates({ isShared }: { isShared: boolean }) {
  const { Gallery, isOpen } = useTemplateStore();

  useEffect(() => {
    if (isOpen) return followWindowWidth();
  }, [isOpen]);

  return (
    <>
      {!isShared && <StartFromTemplate isGalleryOpen={isOpen} />}
      {Gallery && <Gallery />}
    </>
  );
}
