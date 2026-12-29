'use client';

import { Suspense, useEffect, useLayoutEffect, useState } from 'react';
import { getBoardThemeMode } from '@thinkix/shared';
import { TooltipProvider } from '@thinkix/ui';
import { BoardProvider, useBoardState } from '@/features/board/hooks/use-board-state';
import { CollaborativeBoard, ShareDialog, showShareProblem, useRoomSession } from '@/features/collaboration';
import { useBoardStore } from '@/features/storage';
import { CloudSync } from '@/features/sync/components/CloudSync';
import { countCommentsToShare } from '@thinkix/storage';
import { BoardLayout } from './board-layout';
import { LoadingScreen } from './loading-screen';
import { setPageTheme } from './page-theme';

function BoardApp() {
  const { initialize, currentBoard, isLoading } = useBoardStore();
  const { roomId, openRoomId, startRoom, leaveRoom } = useRoomSession();
  const { board } = useBoardState();
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [commentCount, setCommentCount] = useState(0);
  const [area, setArea] = useState<HTMLElement | null>(null);
  const themeMode = getBoardThemeMode(currentBoard?.theme);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  useLayoutEffect(() => {
    if (!isLoading) setPageTheme(themeMode);
  }, [isLoading, themeMode]);

  const share = async () => {
    const count = currentBoard && (await countCommentsToShare(currentBoard.id).catch(() => null));
    if (count === null) {
      showShareProblem('Your browser couldn’t read its comments to tell you how many others would see. Try again.');
      return;
    }
    setCommentCount(count);
    if (count > 0) setIsShareOpen(true);
    else await startRoom();
  };

  const isJoining = roomId !== null && !openRoomId && !board;
  if (isLoading || isJoining) return <LoadingScreen />;

  return (
    <CollaborativeBoard area={area} roomId={openRoomId}>
      <BoardLayout areaRef={setArea} onLeave={leaveRoom} onShare={share} openRoomId={openRoomId} roomId={roomId} />
      <ShareDialog
        commentCount={commentCount}
        isOpen={isShareOpen}
        onOpenChange={setIsShareOpen}
        onShare={startRoom}
      />
      <CloudSync />
    </CollaborativeBoard>
  );
}

export default function HomePage() {
  return (
    <TooltipProvider delayDuration={300} disableHoverableContent>
      <BoardProvider>
        <Suspense fallback={<LoadingScreen />}>
          <BoardApp />
        </Suspense>
      </BoardProvider>
    </TooltipProvider>
  );
}
