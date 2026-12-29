import { useEffect, useRef } from 'react';
import { useRemoteLaser, useSharedLaser, useYjsCollaboration } from '@thinkix/collaboration';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { LaserPlayer } from './laser-player';
import { useIsPresenting } from './present-store';

function PresenterLaser({ talk }: { talk: number }) {
  const { board } = useBoardState();
  const player = useRef<LaserPlayer | null>(null);

  useEffect(() => {
    if (!board) return;
    const laser = new LaserPlayer(board);
    player.current = laser;
    return () => laser.stop();
  }, [board]);

  useRemoteLaser(talk, (trail) => player.current?.play(trail));
  return null;
}

/** Sends the presenter's laser to the room, and shows it to the people who follow. */
export function TalkLaser() {
  const { board, state } = useBoardState();
  const { following } = useYjsCollaboration();
  const isPresenting = useIsPresenting();
  useSharedLaser(board, isPresenting && state.activeTool === 'laser');

  if (following === null || isPresenting) return null;
  return <PresenterLaser key={following} talk={following} />;
}
