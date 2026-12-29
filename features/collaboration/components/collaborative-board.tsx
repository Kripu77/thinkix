'use client';

import { useEffect, useState, type ReactNode } from 'react';
import {
  CollaborationErrorBoundary,
  CollaborationProvider,
  CursorOverlay,
  SyncBusProvider,
  useCursorTracking,
  useOptionalYjsCollaboration,
  useSyncBus,
  useYjsCollaboration,
  type BoardElement,
} from '@thinkix/collaboration';
import { createCommentId, createThreadId } from '@thinkix/collaboration/comments';
import { assignCommentsToRoom, getRoomDatabaseName, useBoardStore } from '@thinkix/storage';
import { Button, LoadingLogo } from '@thinkix/ui';
import { getBoardThemeMode } from '@thinkix/shared';
import type { PlaitBoard, PlaitTheme } from '@plait/core';
import { WarningIcon } from '@phosphor-icons/react';
import { refreshGrid } from '@/features/board/grid';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { CommentRoom } from '@/features/comments';
import { showShareProblem } from '../share-link';

const SLOW_CONNECTION_MS = 2000;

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

/** The comments first: once the room is marked as filled, a reload would not hand them over again. */
async function fillRoom({ roomId, boardId }: { roomId: string; boardId: string }) {
  await assignCommentsToRoom(boardId, roomId, { createThreadId, createCommentId });
  await useBoardStore.getState().markRoomFilled(roomId);
}

function BoardSync() {
  const { board } = useBoardState();
  const { doc, isRoomLoaded } = useYjsCollaboration();
  const openRoom = useBoardStore((state) => state.openRoom);
  const { syncBus } = useSyncBus();

  useEffect(() => {
    if (!board || !doc || !(isRoomLoaded || openRoom?.isUnfilled)) return;

    const showDoc = () => {
      if (doc.theme) applyTheme(board, doc.theme);
      syncBus.emitRemoteChange(doc.read());
      doc.markShown(board.children as BoardElement[]);
    };

    if (openRoom?.isUnfilled) {
      doc.seedIfNew(board.children as BoardElement[], board.theme);
      void fillRoom(openRoom);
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
  }, [board, doc, isRoomLoaded, openRoom, syncBus]);

  return null;
}

function RemoteCursors() {
  const { board } = useBoardState();
  return <CursorOverlay cursors={useCursorTracking(board)} board={board} />;
}

function useHasWaited() {
  const [hasWaited, setHasWaited] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setHasWaited(true), SLOW_CONNECTION_MS);
    return () => clearTimeout(timer);
  }, []);

  return hasWaited;
}

function OfflineWarning() {
  const { isConnected, isRoomLoaded } = useYjsCollaboration();
  return isConnected || !isRoomLoaded ? null : <DelayedOfflineWarning />;
}

function DelayedOfflineWarning() {
  const { isKeptInBrowser } = useYjsCollaboration();
  const hasSaveFailed = useBoardStore((state) => state.saveStatus === 'error');

  if (!useHasWaited()) return null;
  return (
    <div
      role="status"
      className="absolute inset-x-0 bottom-18 z-50 mx-auto flex w-fit items-center gap-2 rounded-lg bg-card px-3 py-2 text-sm whitespace-nowrap shadow-float"
    >
      <WarningIcon className="size-4 text-warning" />
      <span>
        {isKeptInBrowser && !hasSaveFailed
          ? 'Changes will sync when reconnected'
          : 'Offline. Keep this tab open to keep your changes'}
      </span>
    </div>
  );
}

function JoiningRoom({ onLeave }: { onLeave: () => void }) {
  return (
    <div className="relative grid h-full place-items-center bg-background text-foreground">
      <LoadingLogo />
      {useHasWaited() && (
        <div className="absolute inset-x-0 top-1/2 mt-16 grid justify-items-center gap-3 text-sm" role="status">
          Still connecting to the shared board…
          <Button onClick={onLeave} variant="outline">Leave</Button>
        </div>
      )}
    </div>
  );
}

/** Drawing before the room's content is here would be replaced by it. */
function RoomContent({ roomId, onLeave, children }: CollaborativeBoardProps) {
  const { board } = useBoardState();
  const session = useOptionalYjsCollaboration();
  const isUnfilled = useBoardStore((state) => state.openRoom?.isUnfilled);
  // Reading the browser's copy takes a moment, too short to take an open board away for.
  const isReadingCopy = board !== null && !session?.doc;

  if (!roomId || isUnfilled || session?.isRoomLoaded || isReadingCopy) return children;
  return <JoiningRoom onLeave={onLeave} />;
}

interface CollaborativeBoardProps {
  roomId: string | null;
  onLeave: () => void;
  children: ReactNode;
}

export function CollaborativeBoard({ roomId, onLeave, children }: CollaborativeBoardProps) {
  const room = (
    <CollaborationErrorBoundary>
      <BoardSync />
      <RemoteCursors />
      <OfflineWarning />
      <CommentRoom />
    </CollaborationErrorBoundary>
  );
  return (
    <SyncBusProvider>
      <CollaborationProvider
        onError={showShareProblem}
        room={room}
        roomId={roomId}
        databaseName={getRoomDatabaseName(roomId ?? '')}
      >
        <RoomContent onLeave={onLeave} roomId={roomId}>{children}</RoomContent>
      </CollaborationProvider>
    </SyncBusProvider>
  );
}
