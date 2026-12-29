'use client';

import { useEffect, useState, type CSSProperties, type Ref } from 'react';
import dynamic from 'next/dynamic';
import { Button, Hint, LogoMark, Toaster, cn } from '@thinkix/ui';
import { useAgentStore } from '@/features/agent/agent-store';
import { BoardLayoutSlots } from '@/features/board';
import {
  CollaborateButton,
  CollaborationStatusBar,
  CollaborativeAppMenu,
  RoomContent,
} from '@/features/collaboration';
import { BoardComments, CommentButton, PrivateComments } from '@/features/comments';
import { withFrames } from '@/features/frames/plugin/with-frames';
import { useIsInTalk, useShowsComments } from '@/features/present/present-store';
import { BoardSwitcher, useBoardStore } from '@/features/storage';
import { Templates } from '@/features/templates';
import { THEME } from '@/shared/constants';
import { LoadingScreen } from './loading-screen';

const DEFAULT_AGENT_WIDTH = 384;
const FEATURE_PLUGINS = [withFrames];

const BoardCanvas = dynamic(() => import('@/features/board').then((mod) => mod.BoardCanvas), {
  ssr: false,
  loading: LoadingScreen,
});
const BoardToolbar = dynamic(() => import('@/features/toolbar').then((mod) => mod.BoardToolbar), { ssr: false });
const UndoRedoButtons = dynamic(() => import('@/features/toolbar').then((mod) => mod.UndoRedoButtons), { ssr: false });
const SelectionToolbar = dynamic(() => import('@/features/toolbar').then((mod) => mod.SelectionToolbar), { ssr: false });
const ZoomToolbar = dynamic(() => import('@/features/toolbar').then((mod) => mod.ZoomToolbar), { ssr: false });
const AppMenu = dynamic(() => import('@/features/toolbar').then((mod) => mod.AppMenu), { ssr: false });
const GridToolbar = dynamic(() => import('@/features/board/grid/components').then((mod) => mod.GridToolbar), { ssr: false });
const FrameList = dynamic(() => import('@/features/frames').then((mod) => mod.FrameList), { ssr: false });
const FrameListButton = dynamic(() => import('@/features/frames').then((mod) => mod.FrameListButton), { ssr: false });
const PresentButton = dynamic(() => import('@/features/present').then((mod) => mod.PresentButton), { ssr: false });
const PresentMode = dynamic(() => import('@/features/present').then((mod) => mod.PresentMode), { ssr: false });
const AgentPane = dynamic(() => import('@/features/agent').then((mod) => mod.AgentPane), { ssr: false });

interface BoardLayoutProps {
  roomId: string | null;
  // The same room once its board is open.
  openRoomId: string | null;
  onShare: () => void;
  onLeave: () => void;
  areaRef: Ref<HTMLElement>;
}

export function BoardLayout({ roomId, openRoomId, onShare, onLeave, areaRef }: BoardLayoutProps) {
  const { isOpen: isAgentOpen, toggle: toggleAgent } = useAgentStore();
  const [agentWidth, setAgentWidth] = useState(DEFAULT_AGENT_WIDTH);
  const { boards, currentBoard, createBoard, switchBoard, deleteBoard, renameBoard } = useBoardStore();
  const isInTalk = useIsInTalk();
  const showsComments = useShowsComments();

  useEffect(() => {
    if (isInTalk) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.shiftKey || event.altKey || !(event.metaKey || event.ctrlKey)) return;
      if (event.key.toLowerCase() !== 'j') return;
      event.preventDefault();
      if (!event.repeat) toggleAgent();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isInTalk, toggleAgent]);

  // Hiding waits for the fade. Showing does not, because the keyboard goes back to a button at once.
  const fade = isInTalk
    ? 'invisible opacity-0 transition-[opacity,visibility] duration-200'
    : 'transition-opacity duration-200';

  const bars = (
    <div
      className={cn(
        'pointer-events-none @container absolute inset-0 z-50',
        fade,
        // The board takes the pane's place at once. The bars stay where they were while they fade.
        isInTalk && isAgentOpen && 'sm:right-(--agent-width)',
      )}
      inert={isInTalk}
    >
      <SelectionToolbar />
      <GridToolbar />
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
              <CollaborativeAppMenu boardName={currentBoard?.name} onDisableCollaboration={onLeave} roomId={roomId} />
            ) : (
              <AppMenu boardName={currentBoard?.name} onEnableCollaboration={onShare} />
            )}
            <FrameListButton />
          </>
        }
        topCenter={<BoardToolbar />}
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
                  <span className="flex items-center gap-2 @max-[1200px]:hidden">
                    Ask
                    <kbd className="font-sans text-xs text-muted-foreground">⌘J</kbd>
                  </span>
                )}
              </Button>
            </Hint>
            {roomId ? (
              <CollaborationStatusBar roomId={roomId} onDisableCollaboration={onLeave} />
            ) : (
              <>
                <div className={cn(THEME.toolbar.container, 'h-11')}>
                  <CommentButton />
                </div>
                <CollaborateButton onClick={onShare} />
              </>
            )}
            <PresentButton />
          </>
        }
      />
    </div>
  );

  return (
    <div
      className={cn('h-dvh overflow-hidden bg-background', isAgentOpen && !isInTalk && 'agent-docked sm:pr-(--agent-width)')}
      style={{ '--agent-width': `${agentWidth}px` } as CSSProperties}
    >
      <main className="@container relative isolate h-full" ref={areaRef}>
        <RoomContent onLeave={onLeave} roomId={openRoomId}>
          <BoardCanvas boardData={currentBoard} plugins={FEATURE_PLUGINS}>
            <BoardComments isShown={showsComments} />
            {!roomId && currentBoard && <PrivateComments boardId={currentBoard.id} key={currentBoard.id} />}
            <PresentMode />
            {bars}
          </BoardCanvas>
        </RoomContent>
      </main>
      <div className={fade} inert={isInTalk}>
        <AgentPane width={agentWidth} onWidthChange={setAgentWidth} />
      </div>
      <Toaster />
    </div>
  );
}
