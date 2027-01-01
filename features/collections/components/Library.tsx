'use client';

import { useEffect } from 'react';
import { domLayout, LazyMotion, MotionConfig } from 'motion/react';
import { BoardTransforms, PlaitBoard } from '@plait/core';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { blurBoard, focusBoard } from '@/features/board/plugins/with-board-focus';
import { getFittedViewport } from '@/features/board/utils';
import { findPictureFrame } from '@thinkix/file-utils';
import { useBoardStore } from '@thinkix/storage';
import { setLibrary, useLibrary } from '../store';
import { BoardsPage } from './BoardsPage';
import { Flyer } from './Flyer';
import { Panels } from './Panels';

function useQuietBoard(isOpen: boolean): void {
  const { board } = useBoardState();
  const isArriving = useLibrary(({ flight }) => flight?.isToBoard);
  useEffect(() => {
    if (!board) return;
    if (!isOpen) return void (isArriving && focusBoard(board));
    blurBoard(board);
    return () => focusBoard(board);
  }, [board, isArriving, isOpen]);
}

function useFittedNewBoard(): void {
  const { board, state } = useBoardState();
  const newId = useLibrary(({ flight }) => (flight?.isToFit ? flight.boardId : undefined));
  const currentId = useBoardStore((store) => store.currentBoard?.id);
  useEffect(() => {
    if (!board || !newId || newId !== currentId || newId !== state.currentBoardId) return;
    const { width, height } = PlaitBoard.getBoardContainer(board).getBoundingClientRect();
    const { origination, zoom } = getFittedViewport(board, { width, height });
    if (!origination) return;
    BoardTransforms.updateViewport(board, origination, zoom);
    const [x, y] = origination;
    const frame = findPictureFrame(board, { x, y, width: width / zoom, height: height / zoom });
    setLibrary(({ flight }) => ({ flight: flight && { ...flight, landing: { frame, viewport: { origination, zoom } } } }));
  }, [board, currentId, newId, state.currentBoardId]);
}

export function Library() {
  const isOpen = useLibrary((state) => state.isOpen);
  useQuietBoard(isOpen);
  useFittedNewBoard();

  return (
    <LazyMotion features={domLayout} strict>
      <MotionConfig reducedMotion="user">
        <div className="pointer-events-none absolute inset-0 z-60 *:pointer-events-auto" data-library>
          {isOpen && <BoardsPage />}
          <Flyer />
        </div>
        <Panels />
      </MotionConfig>
    </LazyMotion>
  );
}
