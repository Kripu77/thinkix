'use client';

import { useEffect, useState, type ReactNode } from 'react';
import {
  CollaborationErrorBoundary,
  CollaborationProvider,
  CursorOverlay,
  SyncBusProvider,
  useCursorTracking,
  useSyncBus,
  useYjsCollaboration,
  type BoardElement,
} from '@thinkix/collaboration';
import { useBoardStore } from '@thinkix/storage';
import { getBoardThemeMode } from '@thinkix/shared';
import type { PlaitBoard, PlaitTheme } from '@plait/core';
import { WarningIcon } from '@phosphor-icons/react';
import { refreshGrid } from '@/features/board/grid';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { CommentRoom } from '@/features/comments';
import { showShareProblem } from '../share-link';

const OFFLINE_WARNING_DELAY_MS = 2000;

function applyTheme(board: PlaitBoard, theme: PlaitTheme) {
  const mode = getBoardThemeMode(theme);
  if (getBoardThemeMode(board.theme) !== mode) {
    board.theme = theme;
    refreshGrid(board);
  }

  const { currentBoard, updateBoardTheme } = useBoardStore.getState();
  if (currentBoard && getBoardThemeMode(currentBoard.theme) !== mode) {
    void updateBoardTheme(currentBoard.id, theme);
  }
}

function BoardSync({ roomId }: { roomId: string | null }) {
  const { board } = useBoardState();
  const { doc } = useYjsCollaboration();
  const { syncBus } = useSyncBus();

  useEffect(() => {
    if (!board || !doc || !roomId) return;

    const showDoc = () => {
      if (doc.theme) applyTheme(board, doc.theme);
      syncBus.emitRemoteChange(doc.read());
      doc.markShown(board.children as BoardElement[]);
    };

    const { currentBoard, markRoomFilled } = useBoardStore.getState();
    if (currentBoard?.joinedRoomId !== roomId) {
      doc.seedIfNew(board.children as BoardElement[], board.theme);
      void markRoomFilled(roomId);
    }
    showDoc();
    const stopRemote = doc.onRemoteChange(showDoc);
    const stopLocal = syncBus.subscribeToLocalChanges((elements) => doc.write(elements));

    const restoreHistory = doc.takeOverHistory(board);

    return () => {
      stopRemote();
      stopLocal();
      restoreHistory();
    };
  }, [board, doc, roomId, syncBus]);

  return null;
}

function RemoteCursors() {
  const { board } = useBoardState();
  return <CursorOverlay cursors={useCursorTracking(board)} board={board} />;
}

function OfflineWarning() {
  const { isConnected } = useYjsCollaboration();
  return isConnected ? null : <DelayedOfflineWarning />;
}

function DelayedOfflineWarning() {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setIsVisible(true), OFFLINE_WARNING_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  if (!isVisible) return null;
  return (
    <div
      role="status"
      className="absolute inset-x-0 bottom-18 z-50 mx-auto flex w-fit items-center gap-2 rounded-lg bg-card px-3 py-2 text-sm whitespace-nowrap shadow-float"
    >
      <WarningIcon className="size-4 text-warning" />
      <span>Changes will sync when reconnected</span>
    </div>
  );
}

interface CollaborativeBoardProps {
  roomId: string | null;
  children: ReactNode;
}

export function CollaborativeBoard({ roomId, children }: CollaborativeBoardProps) {
  const room = (
    <CollaborationErrorBoundary>
      <BoardSync roomId={roomId} />
      <RemoteCursors />
      <OfflineWarning />
      <CommentRoom />
    </CollaborationErrorBoundary>
  );
  return (
    <SyncBusProvider>
      <CollaborationProvider onError={showShareProblem} room={room} roomId={roomId}>
        {children}
      </CollaborationProvider>
    </SyncBusProvider>
  );
}
