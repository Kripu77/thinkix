'use client';

import { Suspense, useEffect, useLayoutEffect, useState, type CSSProperties } from 'react';
import dynamic from 'next/dynamic';
import { getBoardThemeMode } from '@thinkix/shared';
import { Button, Hint, LoadingLogo, LogoMark, Toaster, TooltipProvider, cn } from '@thinkix/ui';
import { useAgentStore } from '@/features/agent/agent-store';
import { BoardLayoutSlots } from '@/features/board';
import { BoardProvider, useBoardState } from '@/features/board/hooks/use-board-state';
import {
  CollaborateButton,
  CollaborationStatusBar,
  CollaborativeAppMenu,
  CollaborativeBoard,
  ShareDialog,
  showShareProblem,
  useRoomSession,
} from '@/features/collaboration';
import { BoardComments, CommentButton, PrivateComments } from '@/features/comments';
import { withFrames } from '@/features/frames/plugin/with-frames';
import { useIsPresenting } from '@/features/present/present-store';
import { BoardSwitcher, useBoardStore } from '@/features/storage';
import { Templates } from '@/features/templates';
import { countCommentsToShare } from '@thinkix/storage';
import { THEME } from '@/shared/constants';
import { setPageTheme } from './page-theme';

const DEFAULT_AGENT_WIDTH = 384;
const FEATURE_PLUGINS = [withFrames];

function LoadingScreen() {
  return (
    <div className="grid h-dvh place-items-center bg-background text-foreground">
      <LoadingLogo />
    </div>
  );
}

const BoardCanvas = dynamic(() => import('@/features/board').then((mod) => mod.BoardCanvas), {
  ssr: false,
  loading: LoadingScreen,
});
const BoardToolbar = dynamic(() => import('@/features/toolbar').then((mod) => mod.BoardToolbar), { ssr: false });
const UndoRedoButtons = dynamic(() => import('@/features/toolbar').then((mod) => mod.UndoRedoButtons), { ssr: false });
const ZoomToolbar = dynamic(() => import('@/features/toolbar').then((mod) => mod.ZoomToolbar), { ssr: false });
const AppMenu = dynamic(() => import('@/features/toolbar').then((mod) => mod.AppMenu), { ssr: false });
const FrameList = dynamic(() => import('@/features/frames').then((mod) => mod.FrameList), { ssr: false });
const FrameListButton = dynamic(() => import('@/features/frames').then((mod) => mod.FrameListButton), { ssr: false });
const PresentButton = dynamic(() => import('@/features/present').then((mod) => mod.PresentButton), { ssr: false });
const PresentMode = dynamic(() => import('@/features/present').then((mod) => mod.PresentMode), { ssr: false });
const AgentPane = dynamic(() => import('@/features/agent').then((mod) => mod.AgentPane), { ssr: false });

function BoardApp() {
  const { isOpen: isAgentOpen, toggle: toggleAgent } = useAgentStore();
  const [agentWidth, setAgentWidth] = useState(DEFAULT_AGENT_WIDTH);
  const { initialize, boards, currentBoard, isLoading, createBoard, switchBoard, deleteBoard, renameBoard } =
    useBoardStore();
  const { roomId, openRoomId, startRoom, leaveRoom } = useRoomSession();
  const { board } = useBoardState();
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [commentCount, setCommentCount] = useState(0);
  const isPresenting = useIsPresenting();
  const themeMode = getBoardThemeMode(currentBoard?.theme);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  useEffect(() => {
    if (isPresenting) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.shiftKey || event.altKey || !(event.metaKey || event.ctrlKey)) return;
      if (event.key.toLowerCase() !== 'j') return;
      event.preventDefault();
      if (!event.repeat) toggleAgent();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPresenting, toggleAgent]);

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

  const chrome = (
    <>
      <BoardToolbar />
      <Templates isShared={roomId !== null} />
      <FrameList />
      <BoardLayoutSlots
        topLeft={
          <>
            <BoardSwitcher
              boards={boards}
              currentBoardId={currentBoard?.id ?? null}
              onCreateBoard={createBoard}
              onSelectBoard={switchBoard}
              onDeleteBoard={deleteBoard}
              onRenameBoard={renameBoard}
            />
            {roomId ? (
              <CollaborativeAppMenu boardName={currentBoard?.name} onDisableCollaboration={leaveRoom} roomId={roomId} />
            ) : (
              <AppMenu boardName={currentBoard?.name} onEnableCollaboration={share} />
            )}
            <FrameListButton />
          </>
        }
        bottomLeft={
          <>
            <ZoomToolbar />
            <UndoRedoButtons />
          </>
        }
        topRight={
          <>
            <Hint label="Ask Thinkix" shortcut="⌘J">
              <Button
                aria-label="Ask Thinkix"
                aria-pressed={isAgentOpen}
                className={cn(THEME.surface.floating, THEME.toolbar.button, 'h-11 w-auto min-w-11 rounded-xl px-3')}
                data-testid="agent-toggle"
                onClick={toggleAgent}
                size="icon"
                variant="ghost"
              >
                <LogoMark />
                {!roomId && (
                  <span className="flex items-center gap-2 @max-[1100px]:hidden">
                    Ask
                    <kbd className="font-sans text-xs text-muted-foreground">⌘J</kbd>
                  </span>
                )}
              </Button>
            </Hint>
            {roomId ? (
              <CollaborationStatusBar roomId={roomId} onDisableCollaboration={leaveRoom} />
            ) : (
              <>
                <div className={cn(THEME.toolbar.container, 'h-11')}>
                  <CommentButton />
                </div>
                <CollaborateButton onClick={share} />
              </>
            )}
            <PresentButton />
          </>
        }
      />
    </>
  );

  const canvas = (
    <BoardCanvas boardData={currentBoard} isPresenting={isPresenting} plugins={FEATURE_PLUGINS}>
      <BoardComments />
      {!roomId && currentBoard && <PrivateComments boardId={currentBoard.id} key={currentBoard.id} />}
      <PresentMode />
      {!isPresenting && chrome}
    </BoardCanvas>
  );

  return (
    <div
      className={cn('h-dvh overflow-hidden bg-background', isAgentOpen && !isPresenting && 'agent-docked sm:pr-(--agent-width)')}
      style={{ '--agent-width': `${agentWidth}px` } as CSSProperties}
    >
      <main className="@container relative isolate h-full">
        <CollaborativeBoard onLeave={leaveRoom} roomId={openRoomId}>{canvas}</CollaborativeBoard>
      </main>
      <div hidden={isPresenting}>
        <AgentPane width={agentWidth} onWidthChange={setAgentWidth} />
      </div>
      <ShareDialog
        commentCount={commentCount}
        isOpen={isShareOpen}
        onOpenChange={setIsShareOpen}
        onShare={startRoom}
      />
      <Toaster />
    </div>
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
