'use client';

import { useCallback, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useBoardStore } from '@thinkix/storage';
import { sayNotSaved } from '@/features/sync/open-board';
import { shareLink } from '../share-link';

const ROOM_ID = /^[\w-]{1,128}$/;

export function useRoomSession() {
  const router = useRouter();
  const roomParam = useSearchParams().get('room');
  const roomId = roomParam && ROOM_ID.test(roomParam) ? roomParam : null;
  const isLoading = useBoardStore((state) => state.isLoading);
  const currentBoardId = useBoardStore((state) => state.currentBoard?.id);
  const openRoom = useBoardStore((state) => state.openRoom);

  const isOpen = openRoom !== null && openRoom.roomId === roomId;
  const hasSwitchedBoard = isOpen && openRoom.boardId !== currentBoardId;

  const startRoom = useCallback(async () => {
    if (!currentBoardId) return;
    const newRoomId = crypto.randomUUID();
    // Browsers only allow copying straight after the click.
    void shareLink(newRoomId);
    await useBoardStore.getState().linkRoom(newRoomId, currentBoardId);
    router.push(`?room=${newRoomId}`);
  }, [currentBoardId, router]);

  const leaveRoom = useCallback(() => router.push('/'), [router]);

  useEffect(() => {
    const { openRoomBoard, setOpenRoom } = useBoardStore.getState();
    if (!roomId) {
      setOpenRoom(null);
      return;
    }
    if (isLoading || isOpen) return;
    let isCurrent = true;
    void openRoomBoard(roomId).then(
      (roomBoard) => isCurrent && setOpenRoom({ roomId, ...roomBoard }),
      () => {
        sayNotSaved();
        router.push('/');
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [isLoading, isOpen, roomId, router]);

  useEffect(() => {
    if (hasSwitchedBoard) router.push('/');
  }, [hasSwitchedBoard, router]);

  const openRoomId = isOpen && !hasSwitchedBoard ? roomId : null;
  return { roomId, openRoomId, startRoom, leaveRoom };
}
