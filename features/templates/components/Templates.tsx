'use client';

import { LayoutIcon } from '@phosphor-icons/react';
import { useBoard } from '@plait-board/react-board';
import { PlaitBoard } from '@plait/core';
import { Button, cn } from '@thinkix/ui';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { useCommentMode } from '@/features/comments';
import { THEME } from '@/shared/constants';
import { openTemplates, TEMPLATE_PRELOAD, useTemplateStore } from '../template-store';

function StartFromTemplate() {
  const board = useBoard();
  const { state } = useBoardState();
  const { isPlacing } = useCommentMode();
  const isDrawing = isPlacing || !['select', 'hand'].includes(state.activeTool);
  if (board.children.length > 0 || isDrawing) return null;

  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center">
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
  const { Gallery, visit } = useTemplateStore();

  return (
    <>
      {!isShared && <StartFromTemplate />}
      {Gallery && <Gallery key={visit} />}
    </>
  );
}
