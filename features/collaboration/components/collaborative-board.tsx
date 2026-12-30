'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  CollaborationErrorBoundary,
  CollaborationProvider,
  CursorOverlay,
  SyncBusProvider,
  useOptionalYjsCollaboration,
  useRemoteCursors,
  useSharedCursor,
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
import { useAccountName } from '@/features/account';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { CommentRoom } from '@/features/comments';
import { TalkLaser, useIsInTalk } from '@/features/present';
import { useCursorVisibility } from '../cursor-store';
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

function OwnCursor() {
  useSharedCursor(useBoardState().board);
  return null;
}

function RemoteCursors({ showsNames }: { showsNames: boolean }) {
  const { board } = useBoardState();
  return <CursorOverlay board={board} cursors={useRemoteCursors()} showsNames={showsNames} />;
}

function ChosenCursors() {
  const visibility = useCursorVisibility();
  const isInTalk = useIsInTalk();
  return visibility === 'hidden' || isInTalk ? null : <RemoteCursors showsNames={visibility === 'names'} />;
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
      className="absolute inset-x-0 bottom-18 z-50 mx-auto flex w-fit items-center gap-2 rounded-lg bg-card px-3 py-2 text-sm shadow-float max-sm:max-w-[calc(100%-2rem)] sm:whitespace-nowrap"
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

interface RoomContentProps {
  roomId: string | null;
  onLeave: () => void;
  children: ReactNode;
}

export function RoomContent({ roomId, onLeave, children }: RoomContentProps) {
  const { board } = useBoardState();
  const session = useOptionalYjsCollaboration();
  const isUnfilled = useBoardStore((state) => state.openRoom?.isUnfilled);
  const isReadingCopy = board !== null && !session?.doc;

  if (!roomId || isUnfilled || session?.isRoomLoaded || isReadingCopy) return children;
  return <JoiningRoom onLeave={onLeave} />;
}

interface CollaborativeBoardProps {
  roomId: string | null;
  area: HTMLElement | null;
  children: ReactNode;
}

export function CollaborativeBoard({ roomId, area, children }: CollaborativeBoardProps) {
  const accountName = useAccountName();
  const room = area && createPortal(
    <CollaborationErrorBoundary>
      <BoardSync />
      <OwnCursor />
      <ChosenCursors />
      <TalkLaser />
      <OfflineWarning />
      <CommentRoom />
    </CollaborationErrorBoundary>,
    area,
  );
  return (
    <SyncBusProvider>
      <CollaborationProvider
        accountName={accountName}
        onError={showShareProblem}
        room={room}
        roomId={roomId}
        databaseName={getRoomDatabaseName(roomId ?? '')}
      >
        {children}
      </CollaborationProvider>
    </SyncBusProvider>
  );
}
