'use client';

import { useEffect } from 'react';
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
  const { state } = useBoardState();
  const { isPlacing } = useCommentMode();
  const isDrawing = isPlacing || !['select', 'hand'].includes(state.activeTool);
  if (board.children.length > 0 || isDrawing) return null;

  return (
    <div
      className={cn(
        'pointer-events-none absolute inset-0 grid place-content-center justify-items-center gap-3',
        isGalleryOpen && 'invisible',
      )}
    >
      <p className="text-sm text-muted-foreground">Pick a tool to draw, or</p>
      <Button
        className={cn(THEME.surface.floating, 'pointer-events-auto h-11 px-4 hover:bg-accent')}
        onClick={(event) => void openTemplates('insert', event.currentTarget)}
        onWheel={({ deltaX, deltaY }) => PlaitBoard.getViewportContainer(board).scrollBy(deltaX, deltaY)}
        variant="ghost"
        {...TEMPLATE_PRELOAD}
      >
        <LayoutIcon />
        Start from a template
      </Button>
    </div>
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
