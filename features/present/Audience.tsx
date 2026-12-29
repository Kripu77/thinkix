import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { useBoard } from '@plait-board/react-board';
import { PlaitBoard } from '@plait/core';
import { useYjsCollaboration, type Presenter } from '@thinkix/collaboration';
import { Button, cn, toast } from '@thinkix/ui';
import { prefersStill, releaseCamera, stopGlide } from '@/features/board/utils/camera';
import { isCommentOpen, useCommentStore } from '@/features/comments';
import { THEME } from '@/shared/constants';
import { Fade } from './Fade';
import { enterTalk, toggleComments, useIsPresenting } from './present-store';
import { showFrame } from './show-frame';
import { useSurroundStore } from './surround-store';
import { useTalkTool, useTalkView } from './use-talk-view';

const MIN_DRAG = 5;

function FollowedView({ frameId, onLetGo }: { frameId: string | null; onLetGo: () => void }) {
  const board = useBoard();
  const letGo = useEffectEvent(onLetGo);
  const showAgain = useEffectEvent(() => showFrame(board, frameId));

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
    <div className="absolute inset-0 border-2" data-testid="follow-border" style={{ borderColor: leader.color }}>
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

// The width follows from the words and buttons inside, so there is none that CSS could start from.
function useSmoothWidth(ref: RefObject<HTMLElement | null>, content: string): void {
  const lastWidth = useRef<number>(undefined);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const [running] = element.getAnimations();
    const from = running ? element.offsetWidth : lastWidth.current;
    running?.cancel();
    const to = element.offsetWidth;
    lastWidth.current = to;
    if (from === undefined || from === to || prefersStill()) return;
    element.animate({ width: [`${from}px`, `${to}px`] }, { duration: 200, easing: 'ease-out' });
  }, [ref, content]);
}

interface FollowCardProps {
  presenter: Presenter;
  isFollowing: boolean;
  isAsking: boolean;
  onFollow: () => void;
  onLetGo: () => void;
  onDecline: () => void;
}

function FollowCard({ presenter, isFollowing, isAsking, onFollow, onLetGo, onDecline }: FollowCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const followLabel = isAsking ? 'Follow' : `Follow ${presenter.name}`;
  const label = isFollowing ? 'Stop following' : followLabel;
  useSmoothWidth(cardRef, label);

  return (
    <div
      className={cn(THEME.toolbar.container, 'pointer-events-auto h-11 max-w-full justify-center gap-1 overflow-clip px-1.5')}
      data-testid="follow-card"
      ref={cardRef}
    >
      {isAsking && (
        <>
          <span className="min-w-0 truncate pr-1 pl-2 text-sm" role="status">
            {presenter.name} is presenting
          </span>
          <Button onClick={onDecline} variant="ghost">
            Not now
          </Button>
        </>
      )}
      {/* One button for both, so the keyboard stays on it. */}
      <Button key="follow" onClick={isFollowing ? onLetGo : onFollow} variant={isAsking ? 'default' : 'ghost'}>
        {label}
      </Button>
    </div>
  );
}

// Never follows on its own, except for someone who arrives during a talk: see useFollowOnArrival.
export function Audience() {
  const { presenters, following, setFollowing } = useYjsCollaboration();
  const isPresenting = useIsPresenting();
  const [declinedTalk, setDeclinedTalk] = useState<number | null>(null);
  const [newest] = presenters;
  const leader = following === null || isPresenting ? undefined : newest;
  const leaderName = useRef('');

  const newestTalk = newest?.presenting.startedAt;
  const letGo = () => {
    setDeclinedTalk(newestTalk ?? null);
    setFollowing(null);
  };

  const handleTalkChange = useEffectEvent(() => {
    if (newest) leaderName.current = newest.name;
    if (following === null) return;
    if (isPresenting) {
      setFollowing(null);
    } else if (newestTalk !== undefined) {
      setFollowing(newestTalk);
    } else {
      setFollowing(null);
      // Empty for a talk that was over before the board was here.
      if (!leaderName.current) return;
      toast(`${leaderName.current} stopped presenting`, { description: 'You can move around freely again.' });
    }
  });
  useEffect(() => handleTalkChange(), [newestTalk, isPresenting]);

  const isCardShown = newest !== undefined && !isPresenting;
  return (
    <>
      {leader && <FollowedView frameId={leader.presenting.frameId} onLetGo={letGo} />}
      <Fade className="z-50" isShown={leader !== undefined}>
        {leader && <FollowBorder leader={leader} />}
      </Fade>
      <Fade
        className={cn(
          'top-auto bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 flex justify-center px-2',
          isCardShown && !leader && '@max-[1200px]:-translate-y-14',
        )}
        isShown={isCardShown}
      >
        {newest && (
          <FollowCard
            isAsking={!leader && declinedTalk !== newestTalk}
            isFollowing={leader !== undefined}
            onDecline={() => setDeclinedTalk(newest.presenting.startedAt)}
            onFollow={() => setFollowing(newest.presenting.startedAt)}
            onLetGo={letGo}
            presenter={newest}
          />
        )}
      </Fade>
    </>
  );
}
