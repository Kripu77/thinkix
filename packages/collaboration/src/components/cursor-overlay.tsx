'use client';

import { memo, useEffect, useState } from 'react';
import { PlaitBoard } from '@plait/core';
import { createPortal } from 'react-dom';
import { observeBoardGeometry, placeRemoteCursors, type RemoteCursors } from '../remote-cursors';
import type { CollaborationUser } from '../types';

const IDLE_CHECK_INTERVAL_MS = 5000;
const ARROW_TIP = 2.4;
/** How close to a pointer mine has to be to read whose it is. */
const NEAR_PX = 34;

interface CursorMarkerProps {
  user: CollaborationUser;
  x: number;
  y: number;
  hasName: boolean;
}

const CursorMarker = memo(function CursorMarker({ user, x, y, hasName }: CursorMarkerProps) {
  return (
    <div
      className="absolute top-0 left-0 transition-transform duration-75 ease-linear motion-reduce:transition-none"
      data-testid="remote-cursor"
      style={{ transform: `translate(${Math.round(x - ARROW_TIP)}px, ${Math.round(y - ARROW_TIP)}px)` }}
    >
      <svg width={24} height={24} viewBox="0 0 20 20" fill="none">
        <path
          d="M2 2L17 7.5L10.5 10.5L7.5 17L2 2Z"
          fill={user.color}
          stroke="white"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
      <div
        className="absolute top-5 left-4 max-w-48 truncate rounded-md px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-white transition-opacity duration-150 not-data-shown:opacity-0"
        data-shown={hasName || undefined}
        style={{ backgroundColor: user.color }}
      >
        {user.name}
      </div>
    </div>
  );
});

/** Where this tab's pointer is over the board, in the board's own pixels. */
function useOwnPointer(board: PlaitBoard | null, isWatching: boolean) {
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!board || !isWatching) return;
    const container = PlaitBoard.getBoardContainer(board);
    const watch = new AbortController();
    const handleMove = ({ clientX, clientY }: PointerEvent) => {
      const { left, top } = container.getBoundingClientRect();
      setPointer({ x: clientX - left, y: clientY - top });
    };
    container.addEventListener('pointermove', handleMove, { signal: watch.signal });
    container.addEventListener('pointerleave', () => setPointer(null), { signal: watch.signal });
    return () => watch.abort();
  }, [board, isWatching]);

  return pointer;
}

interface CursorOverlayProps {
  cursors: RemoteCursors;
  board: PlaitBoard | null;
  /** Without names, a pointer still says whose it is once mine comes close. */
  showsNames: boolean;
}

export function CursorOverlay({ cursors, board, showsNames }: CursorOverlayProps) {
  const [placed, setPlaced] = useState<ReturnType<typeof placeRemoteCursors>>([]);
  const pointer = useOwnPointer(board, !showsNames);
  const isNear = (x: number, y: number) => pointer !== null && Math.hypot(x - pointer.x, y - pointer.y) < NEAR_PX;

  useEffect(() => {
    if (!board || cursors.size === 0) return;
    const place = () => setPlaced(placeRemoteCursors(board, cursors, Date.now()));

    place();
    const stopObserving = observeBoardGeometry(board, place);
    const idleTimer = setInterval(place, IDLE_CHECK_INTERVAL_MS);
    return () => {
      stopObserving();
      clearInterval(idleTimer);
      setPlaced([]);
    };
  }, [board, cursors]);

  if (!board || placed.length === 0) return null;

  return createPortal(
    <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
      {placed.map(({ id, user, x, y }) => (
        <CursorMarker hasName={showsNames || isNear(x, y)} key={id} user={user} x={x} y={y} />
      ))}
    </div>,
    PlaitBoard.getBoardContainer(board),
  );
}
