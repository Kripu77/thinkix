'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { createPortal } from 'react-dom';
import { useBoard } from '@plait-board/react-board';
import { PlaitBoard } from '@plait/core';
import { forgetNeverDrawn, useBoardStore } from '@thinkix/storage';
import { cn } from '@thinkix/ui';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { useCommentMode } from '@/features/comments';
import { StartFromTemplate, useTemplateStore } from '@/features/templates';

const Greeting = dynamic(() => import('./Greeting').then((module) => module.Greeting), { ssr: false });

export function EmptyBoard() {
  const board = useBoard();
  const { board: drawnBoard, state } = useBoardState();
  const { isPlacing } = useCommentMode();
  const isGalleryOpen = useTemplateStore(({ isOpen }) => isOpen);
  const hasNeverDrawn = useBoardStore(({ neverDrawnId, currentBoard }) => neverDrawnId !== undefined && neverDrawnId === currentBoard?.id);
  const [mayBeNew, setMayBeNew] = useState(hasNeverDrawn);
  const isEmpty = board.children.length === 0;
  const hasTool = isPlacing || !['select', 'hand'].includes(state.activeTool);

  useEffect(() => {
    if (hasNeverDrawn && !isEmpty) void forgetNeverDrawn();
  }, [hasNeverDrawn, isEmpty]);

  if (board !== drawnBoard) return null;
  if (!mayBeNew && (hasTool || !isEmpty)) return null;

  return createPortal(
    <div className={cn('pointer-events-none sticky bottom-0 left-0 h-0', isGalleryOpen && 'invisible')}>
      {mayBeNew ? <Greeting hasTool={hasTool} onLeave={() => setMayBeNew(false)} /> : <StartFromTemplate />}
    </div>,
    PlaitBoard.getViewportContainer(board),
  );
}
