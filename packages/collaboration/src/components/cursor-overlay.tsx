'use client';

import { memo, useEffect, useState } from 'react';
import { PlaitBoard } from '@plait/core';
import { createPortal } from 'react-dom';
import { observeBoardGeometry, placeRemoteCursors, type RemoteCursors } from '../remote-cursors';
import type { CollaborationUser } from '../types';

const IDLE_CHECK_INTERVAL_MS = 5000;
const ARROW_TIP = { x: 5.5, y: 3.5 };

const CursorMarker = memo(function CursorMarker({ user, x, y }: { user: CollaborationUser; x: number; y: number }) {
  return (
    <div
      className="absolute top-0 left-0 will-change-transform"
      data-testid="remote-cursor"
      style={{ transform: `translate(${x - ARROW_TIP.x}px, ${y - ARROW_TIP.y}px)` }}
    >
      <svg width={24} height={24} viewBox="0 0 24 24" fill="none" className="drop-shadow-md">
        <path
          d="M5.5 3.5L19 12L12 13L9 20L5.5 3.5Z"
          fill={user.color}
          stroke="white"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
      <div
        className="absolute left-4 top-4 flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium text-white shadow-sm"
        style={{ backgroundColor: user.color }}
      >
        {user.avatar && (
          <img src={user.avatar} alt="" className="h-4 w-4 shrink-0 rounded-full bg-white shadow-sm" />
        )}
        <span>{user.name}</span>
      </div>
    </div>
  );
});

export function CursorOverlay({ cursors, board }: { cursors: RemoteCursors; board: PlaitBoard | null }) {
  const [placed, setPlaced] = useState<ReturnType<typeof placeRemoteCursors>>([]);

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
        <CursorMarker key={id} user={user} x={x} y={y} />
      ))}
    </div>,
    PlaitBoard.getBoardContainer(board),
  );
}
