'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useBoardStore } from '@thinkix/storage';
import { shareLink } from '../share-link';

const ROOM_ID = /^[\w-]{1,128}$/;

/** The `?room=` parameter alone decides whether this tab is collaborating. */
export function useRoomSession() {
  const router = useRouter();
  const roomParam = useSearchParams().get('room');
  const roomId = roomParam && ROOM_ID.test(roomParam) ? roomParam : null;
  const isLoading = useBoardStore((state) => state.isLoading);
  const currentBoardId = useBoardStore((state) => state.currentBoard?.id);
  const [opened, setOpened] = useState<{ roomId: string; boardId: string } | null>(null);

  if (!roomId && opened) setOpened(null);

  const isOpen = opened !== null && opened.roomId === roomId;
  const hasSwitchedBoard = isOpen && opened.boardId !== currentBoardId;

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

  const openRoomId = isOpen && !hasSwitchedBoard ? roomId : null;
  return { roomId, openRoomId, startRoom, leaveRoom };
}
