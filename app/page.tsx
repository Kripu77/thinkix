'use client';

import { Suspense, useEffect, useLayoutEffect, useState, type CSSProperties } from 'react';
import dynamic from 'next/dynamic';
import { SparkleIcon } from '@phosphor-icons/react';
import { getBoardThemeMode, isDarkBoardTheme } from '@thinkix/shared';
import { Button, LoadingLogo, TooltipProvider, cn } from '@thinkix/ui';
import { BoardLayoutSlots } from '@/features/board';
import { BoardProvider } from '@/features/board/hooks/use-board-state';
import {
  CollaborateButton,
  CollaborationStartDialog,
  CollaborationStatusBar,
  CollaborativeAppMenu,
  CollaborativeBoard,
  Room,
  useRoomSession,
} from '@/features/collaboration';
import { BoardSwitcher, useBoardStore } from '@/features/storage';
import { THEME } from '@/shared/constants';

const DEFAULT_AGENT_WIDTH = 384;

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
const AgentPane = dynamic(() => import('@/features/agent').then((mod) => mod.AgentPane), { ssr: false });

function BoardApp() {
  const [isAgentOpen, setIsAgentOpen] = useState(false);
  const [agentWidth, setAgentWidth] = useState(DEFAULT_AGENT_WIDTH);
  const { initialize, boards, currentBoard, isLoading, createBoard, switchBoard, deleteBoard, renameBoard } =
    useBoardStore();
  const { roomId, isOpening, isInviteOpen, closeInvite, startRoom, leaveRoom } = useRoomSession();
  const themeMode = getBoardThemeMode(currentBoard?.theme);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'j') {
        event.preventDefault();
        setIsAgentOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useLayoutEffect(() => {
    document.documentElement.dataset.boardTheme = themeMode;
    document.documentElement.classList.toggle('dark', isDarkBoardTheme(themeMode));
  }, [themeMode]);

  if (isLoading || isOpening) return <LoadingScreen />;

  const canvas = (
    <BoardCanvas boardData={currentBoard}>
      <BoardToolbar />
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
              <AppMenu boardName={currentBoard?.name} onEnableCollaboration={startRoom} />
            )}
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
            <Button
              aria-label="Ask Thinkix"
              aria-pressed={isAgentOpen}
              className={cn(THEME.surface.floating, 'size-11 hover:bg-accent')}
              data-testid="agent-toggle"
              onClick={() => setIsAgentOpen((open) => !open)}
              size="icon"
              title="Ask Thinkix (⌘J)"
              variant="ghost"
            >
              <SparkleIcon />
            </Button>
            {roomId ? (
              <CollaborationStatusBar roomId={roomId} onDisableCollaboration={leaveRoom} />
            ) : (
              <CollaborateButton onClick={startRoom} />
            )}
          </>
        }
      />
    </BoardCanvas>
  );

  return (
    <div
      className={cn('h-dvh overflow-hidden bg-background', isAgentOpen && 'sm:pr-(--agent-width)')}
      style={{ '--agent-width': `${agentWidth}px` } as CSSProperties}
    >
      <main className="@container relative isolate h-full">
        {roomId ? (
          <Room key={roomId} roomId={roomId}>
            <CollaborativeBoard>{canvas}</CollaborativeBoard>
          </Room>
        ) : (
          canvas
        )}
      </main>
      <AgentPane
        open={isAgentOpen}
        onClose={() => setIsAgentOpen(false)}
        width={agentWidth}
        onWidthChange={setAgentWidth}
      />
      <CollaborationStartDialog open={isInviteOpen} onOpenChange={closeInvite} roomId={roomId ?? ''} />
    </div>
  );
}

export default function HomePage() {
  return (
    <TooltipProvider delayDuration={300}>
      <BoardProvider>
        <Suspense fallback={<LoadingScreen />}>
          <BoardApp />
        </Suspense>
      </BoardProvider>
    </TooltipProvider>
  );
}
