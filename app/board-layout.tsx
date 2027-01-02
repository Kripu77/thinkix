'use client';

import { useState, type CSSProperties, type Ref } from 'react';
import dynamic from 'next/dynamic';
import { createPortal } from 'react-dom';
import { LogoMark, Toaster, cn, useIsCompact } from '@thinkix/ui';
import { useAccountStore, useSession } from '@/features/account/account-store';
import { openUpgrade } from '@/features/pro/pro-store';
import { useAgentStore } from '@/features/agent/agent-store';
import { BoardLayoutSlots } from '@/features/board';
import { CollaborateButton, CollaborativeAppMenu, RoomContent } from '@/features/collaboration';
import { BoardSwitcher, useLibrary, useLibraryParts } from '@/features/collections';
import { BoardComments, CommentButton, PrivateComments } from '@/features/comments';
import { AgentsDialog } from '@/features/connected-agents';
import { withFrames } from '@/features/frames/plugin/with-frames';
import { getFadeClass } from '@/features/present/Fade';
import { useIsInTalk, useShowsComments } from '@/features/present/present-store';
import { useBoardStore } from '@/features/storage';
import { Templates } from '@/features/templates';
import { withVideoSize } from '@/features/videos/with-video-size';
import { ToolbarButton } from '@/features/toolbar/components/ToolbarButton';
import { COMMAND_KEYS, THEME } from '@/shared/constants';
import { LoadingScreen } from './loading-screen';

const DEFAULT_AGENT_WIDTH = 384;
const FEATURE_PLUGINS = [withFrames, withVideoSize];

const FullLoadingScreen = () => createPortal(<div className="fixed inset-0 z-50"><LoadingScreen /></div>, document.body);

const BoardCanvas = dynamic(() => import('@/features/board').then((mod) => mod.BoardCanvas), {
  ssr: false,
  loading: FullLoadingScreen,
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
const LinkCard = dynamic(() => import('@/features/links/LinkCard').then((mod) => mod.LinkCard), { ssr: false });
const VideoPlayer = dynamic(() => import('@/features/videos/VideoPlayer').then((mod) => mod.VideoPlayer), { ssr: false });
const PresentMode = dynamic(() => import('@/features/present').then((mod) => mod.PresentMode), { ssr: false });
const PictureMaker = dynamic(() => import('@/features/pictures/PictureMaker').then((mod) => mod.PictureMaker), { ssr: false });
const CollaborationStatusBar = dynamic(
  () => import('@/features/collaboration/components/collaboration-status-bar').then((mod) => mod.CollaborationStatusBar),
  { ssr: false },
);
const AgentPane = dynamic(() => import('@/features/agent').then((mod) => mod.AgentPane), { ssr: false });

interface BoardLayoutProps {
  roomId: string | null;
  openRoomId: string | null;
  onShare: () => void;
  onLeave: () => void;
  areaRef: Ref<HTMLElement>;
}

export function BoardLayout({ roomId, openRoomId, onShare, onLeave, areaRef }: BoardLayoutProps) {
  const { isOpen: isAgentOpen, toggle: toggleAgent } = useAgentStore();
  const [agentWidth, setAgentWidth] = useState(DEFAULT_AGENT_WIDTH);
  const currentBoard = useBoardStore((state) => state.currentBoard);
  const { Library } = useLibraryParts();
  const isLibraryOpen = useLibrary((state) => state.isOpen);
  const isPicking = useLibrary((state) => state.pickedIds.length > 0);
  const panelKind = useLibrary(({ panel }) => panel?.kind);
  const isInTalk = useIsInTalk();
  const isCompact = useIsCompact();
  const showsComments = useShowsComments();
  const isGuest = useSession().status === 'guest';
  const openSignIn = useAccountStore((state) => state.openSignIn);

  const fade = getFadeClass(!isInTalk);

  const bars = (
    <div
      className={cn(
        'pointer-events-none @container absolute top-[env(safe-area-inset-top)] right-[env(safe-area-inset-right)] bottom-[env(safe-area-inset-bottom)] left-[env(safe-area-inset-left)] z-50',
        fade,
        isInTalk && isAgentOpen && 'sm:right-(--agent-width)',
        isAgentOpen && !isInTalk && 'max-sm:bottom-0',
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
            <BoardSwitcher />
            {roomId ? (
              <CollaborativeAppMenu boardName={currentBoard?.name} onDisableCollaboration={onLeave} roomId={roomId} />
            ) : (
              <AppMenu boardName={currentBoard?.name} onEnableCollaboration={onShare} />
            )}
            {!isCompact && <FrameListButton />}
          </>
        }
        topCenter={<BoardToolbar />}
        bottomLeft={
          <>
            <ZoomToolbar />
            {!isCompact && (
              <div className={THEME.control.container}>
                <UndoRedoButtons />
              </div>
            )}
          </>
        }
        topRight={
          <div className={cn(THEME.toolbar.container, 'compact:p-0 max-[359px]:[&_button]:min-w-9')} data-testid="top-right-bar">
            <ToolbarButton
              className="w-auto min-w-9 px-2"
              data-testid="agent-toggle"
              isActive={isAgentOpen}
              label="Ask Thinkix"
              onClick={toggleAgent}
              shortcut={COMMAND_KEYS.ask}
            >
              <LogoMark />
              {!roomId && <span className="@max-[1200px]:hidden">Ask</span>}
            </ToolbarButton>
            <CommentButton />
            {roomId ? (
              <CollaborationStatusBar roomId={roomId} onDisableCollaboration={onLeave} />
            ) : (
              <CollaborateButton onClick={onShare} />
            )}
            <PresentButton />
          </div>
        }
      />
    </div>
  );

  return (
    <div
      className={cn('h-dvh overflow-hidden bg-background', isAgentOpen && !isInTalk && 'agent-docked max-sm:pb-(--agent-sheet) sm:pr-(--agent-width)')}
      style={{ '--agent-width': `${agentWidth}px`, '--agent-sheet': 'max(40dvh, 18rem)' } as CSSProperties}
    >
      <main className="@container relative isolate h-full" ref={areaRef}>
        <div className="contents" inert={isLibraryOpen}>
          <RoomContent onLeave={onLeave} roomId={openRoomId}>
            <BoardCanvas boardData={currentBoard} plugins={FEATURE_PLUGINS}>
              <BoardComments isShown={showsComments} />
              {!roomId && currentBoard && <PrivateComments boardId={currentBoard.id} key={currentBoard.id} />}
              <LinkCard />
              <VideoPlayer />
              <PresentMode />
              {bars}
            </BoardCanvas>
          </RoomContent>
        </div>
        {Library ? <Library /> : isLibraryOpen && <div className="absolute inset-0 z-60 bg-muted dark:bg-background" />}
      </main>
      <div className={fade} inert={isInTalk}>
        <AgentPane
          onSignIn={isGuest ? openSignIn : undefined}
          onUpgrade={openUpgrade}
          onWidthChange={setAgentWidth}
          width={agentWidth}
        />
      </div>
      {currentBoard && <AgentsDialog onShare={onShare} roomId={roomId} />}
      {currentBoard && <PictureMaker />}
      <Toaster isAtTop={panelKind !== undefined && (isCompact || panelKind !== 'new-board')} isRaised={isPicking} />
    </div>
  );
}
