'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useBoardStore } from '@thinkix/storage';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { saveCanvas } from '@/features/storage';

const ROOM_ID = /^[\w-]{1,128}$/;

/** The `?room=` parameter alone decides whether this tab is collaborating. */
export function useRoomSession() {
  const router = useRouter();
  const roomParam = useSearchParams().get('room');
  const roomId = roomParam && ROOM_ID.test(roomParam) ? roomParam : null;
  const { board } = useBoardState();
  const isLoading = useBoardStore((state) => state.isLoading);
  const currentBoardId = useBoardStore((state) => state.currentBoard?.id);
  const [opened, setOpened] = useState<{ roomId: string; boardId: string } | null>(null);
  const [startedRoomId, setStartedRoomId] = useState<string | null>(null);

  if (!roomId && opened) setOpened(null);

  const isOpen = opened !== null && opened.roomId === roomId;
  const hasSwitchedBoard = isOpen && opened.boardId !== currentBoardId;

  // The board remounts when a room opens or closes, so edits still waiting for autosave are stored first.
  const saveNow = useCallback(async () => {
    if (board && currentBoardId) await saveCanvas(currentBoardId, board);
  }, [board, currentBoardId]);

  const startRoom = useCallback(async () => {
    if (!currentBoardId) return;
    const newRoomId = crypto.randomUUID();
    await saveNow();
    await useBoardStore.getState().linkRoom(newRoomId, currentBoardId);
    setStartedRoomId(newRoomId);
    router.push(`?room=${newRoomId}`);
  }, [currentBoardId, router, saveNow]);

  const leaveRoom = useCallback(async () => {
    await saveNow();
    router.push('/');
  }, [router, saveNow]);

  useEffect(() => {
    if (isLoading || !roomId || isOpen) return;
    let isCurrent = true;
    void useBoardStore
      .getState()
      .openRoomBoard(roomId)
      .then((boardId) => isCurrent && setOpened({ roomId, boardId }));
    return () => {
      isCurrent = false;
    };
  }, [isLoading, isOpen, roomId]);

  useEffect(() => {
    if (hasSwitchedBoard) router.push('/');
  }, [hasSwitchedBoard, router]);

  return {
    roomId,
    isOpening: roomId !== null && (!isOpen || hasSwitchedBoard),
    isInviteOpen: roomId !== null && startedRoomId === roomId,
    closeInvite: () => setStartedRoomId(null),
    startRoom,
    leaveRoom,
  };
}
