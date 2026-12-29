import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { useBoard } from '@plait-board/react-board';
import { PlaitBoard } from '@plait/core';
import { useYjsCollaboration, type Presenter } from '@thinkix/collaboration';
import { Button, cn, toast } from '@thinkix/ui';
import { releaseCamera, stopGlide } from '@/features/board/utils/camera';
import { isCommentOpen, useCommentStore } from '@/features/comments';
import { THEME } from '@/shared/constants';
import { enterTalk, toggleComments, useIsPresenting } from './present-store';
import { showFrame } from './show-frame';
import { useSurroundStore } from './surround-store';
import { useTalkTool, useTalkView } from './use-talk-view';

/** Whoever shows up this soon after the room opened was already presenting. */
const ARRIVAL_MS = 3000;
const MIN_DRAG = 5;

/** Shows what the presenter shows, fitted to this screen, until the person moves the board. */
function FollowedView({ frameId, onLetGo }: { frameId: string | null; onLetGo: () => void }) {
  const board = useBoard();
  const letGo = useEffectEvent(onLetGo);
  const showAgain = useEffectEvent(() => void showFrame(board, frameId));

  // Before the view moves to the talk, which useTalkView does in the same phase.
  useLayoutEffect(() => {
    const home = enterTalk(board);
    return () => {
      stopGlide(board);
      useSurroundStore.setState({ hole: null, opacity: 0 });
      releaseCamera(board, home);
    };
  }, [board]);

  useTalkView(frameId);
  useTalkTool('hand');

  useEffect(() => {
    const container = PlaitBoard.getBoardContainer(board);
    const watch = new AbortController();
    const { signal } = watch;
    let press: { x: number; y: number } | null = null;

    container.addEventListener('wheel', () => letGo(), { passive: true, signal });
    container.addEventListener('pointerdown', ({ x, y }) => (press = { x, y }), { signal });
    window.addEventListener(
      'pointermove',
      ({ x, y }) => {
        if (press && Math.hypot(x - press.x, y - press.y) > MIN_DRAG) letGo();
      },
      { signal },
    );
    window.addEventListener(
      'pointerup',
      () => {
        // Any press stops the view, and this one was not a drag.
        if (press) showAgain();
        press = null;
        // Plait gives the board the keyboard after a press, and with it Delete and paste.
        board.selection = null;
      },
      { signal },
    );
    window.addEventListener(
      'keydown',
      ({ key, metaKey, ctrlKey, altKey, shiftKey, repeat, target }) => {
        // An open comment takes Esc first.
        if (key === 'Escape' && !isCommentOpen(useCommentStore.getState())) letGo();
        const isTyping = target instanceof Element && target.closest('textarea') !== null;
        const hasModifier = metaKey || ctrlKey || altKey || shiftKey;
        if (key.toLowerCase() === 'c' && !hasModifier && !repeat && !isTyping) toggleComments();
      },
      { capture: true, signal },
    );
    return () => watch.abort();
  }, [board]);

  return null;
}

function FollowBorder({ leader }: { leader: Presenter }) {
  return (
    <div
      className="pointer-events-none absolute inset-0 z-50 border-2"
      data-testid="follow-border"
      style={{ borderColor: leader.color }}
    >
      <span
        className="absolute top-0 left-1/2 max-w-64 -translate-x-1/2 truncate rounded-b-md px-2.5 pt-0.5 pb-1 text-xs font-medium text-white"
        role="status"
        style={{ backgroundColor: leader.color }}
      >
        Following {leader.name}
      </span>
    </div>
  );
}

/** Asks people in a room to follow a talk, and follows it. Never on its own, except for someone who arrives during one. */
export function Audience() {
  const { presenters, following, setFollowing, isConnected } = useYjsCollaboration();
  const isPresenting = useIsPresenting();
  const [declinedTalk, setDeclinedTalk] = useState<number | null>(null);
  const [newest] = presenters;
  const leader = following === null || isPresenting ? undefined : newest;
  const leaderName = useRef('');
  const arrivedAt = useRef<number | null>(null);

  const newestTalk = newest?.presenting.startedAt;
  const letGo = () => {
    setDeclinedTalk(newestTalk ?? null);
    setFollowing(null);
  };

  useEffect(() => {
    if (isConnected) arrivedAt.current ??= Date.now();
  }, [isConnected]);

  const handleTalkChange = useEffectEvent(() => {
    if (isPresenting) {
      if (following !== null) setFollowing(null);
      return;
    }
    if (following === null) {
      const hasJustArrived = arrivedAt.current !== null && Date.now() - arrivedAt.current < ARRIVAL_MS;
      if (newestTalk !== undefined && hasJustArrived) setFollowing(newestTalk);
      return;
    }
    if (newestTalk === undefined) {
      toast(`${leaderName.current} stopped presenting`, { description: 'You can move around freely again.' });
      setFollowing(null);
    } else if (newestTalk !== following) {
      setFollowing(newestTalk);
    }
  });
  useEffect(() => handleTalkChange(), [newestTalk, isPresenting]);

  useEffect(() => {
    if (leader) leaderName.current = leader.name;
  }, [leader]);

  if (!newest || isPresenting) return null;

  const isAsking = !leader && declinedTalk !== newestTalk;
  const followLabel = isAsking ? 'Follow' : `Follow ${newest.name}`;
  return (
    <>
      {leader && (
        <>
          <FollowedView frameId={leader.presenting.frameId} onLetGo={letGo} />
          <FollowBorder leader={leader} />
        </>
      )}
      <div className="pointer-events-none absolute inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 flex justify-center px-2 @max-[1200px]:not-data-following:bottom-18" data-following={leader ? '' : undefined}>
        <div className={cn(THEME.toolbar.container, 'pointer-events-auto h-11 max-w-full gap-1 px-1.5')} data-testid="follow-card">
          {isAsking && (
            <>
              <span className="min-w-0 truncate pr-1 pl-2 text-sm" role="status">
                {newest.name} is presenting
              </span>
              <Button onClick={() => setDeclinedTalk(newest.presenting.startedAt)} variant="ghost">
                Not now
              </Button>
            </>
          )}
          {/* One button for both, so the keyboard stays on it. */}
          <Button
            key="follow"
            onClick={() => (leader ? letGo() : setFollowing(newest.presenting.startedAt))}
            variant={isAsking ? 'default' : 'ghost'}
          >
            {leader ? 'Stop following' : followLabel}
          </Button>
        </div>
      </div>
    </>
  );
}
