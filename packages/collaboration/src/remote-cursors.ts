import {
  PlaitBoard,
  toHostPoint,
  toHostPointFromViewBoxPoint,
  toScreenPointFromHostPoint,
  toViewBoxPoint,
} from '@plait/core';
import type { CollaborationUser, Cursor } from './types';
import { toUser } from './user-identity';

const IDLE_TIMEOUT_MS = 30_000;

export interface RemoteCursor {
  user: CollaborationUser;
  cursor: Cursor;
  lastMovedAt: number;
}

export type RemoteCursors = ReadonlyMap<number, RemoteCursor>;

interface RemotePeer {
  connectionId: number;
  /** Set by the server. Anything in `presence` is only what that browser claims. */
  id?: string;
  presence: { name?: string; cursor?: Cursor | null };
}

export function trackRemoteCursors(previous: RemoteCursors, peers: readonly RemotePeer[], now: number): RemoteCursors {
  const next = new Map<number, RemoteCursor>();
  for (const { connectionId, id, presence: { name, cursor } } of peers) {
    const user = toUser(id, name);
    if (!user || !cursor) continue;
    const known = previous.get(connectionId);
    const hasMoved = known?.cursor.x !== cursor.x || known.cursor.y !== cursor.y;
    next.set(connectionId, { user, cursor, lastMovedAt: hasMoved ? now : known.lastMovedAt });
  }
  return next;
}

/** Converts through the board's drawn geometry, so the result does not depend on window size. */
export function toBoardCursor(board: PlaitBoard, clientX: number, clientY: number): Cursor {
  const [x, y] = toViewBoxPoint(board, toHostPoint(board, clientX, clientY));
  return { x, y };
}

export function placeRemoteCursors(board: PlaitBoard, cursors: RemoteCursors, now: number) {
  const frame = PlaitBoard.getBoardContainer(board).getBoundingClientRect();
  return [...cursors].flatMap(([id, { user, cursor, lastMovedAt }]) => {
    const [clientX, clientY] = toScreenPointFromHostPoint(
      board,
      toHostPointFromViewBoxPoint(board, [cursor.x, cursor.y]),
    );
    const x = clientX - frame.left;
    const y = clientY - frame.top;
    const isVisible =
      now - lastMovedAt <= IDLE_TIMEOUT_MS && x >= 0 && x <= frame.width && y >= 0 && y <= frame.height;
    return isVisible ? [{ id, user, x, y }] : [];
  });
}

/** Runs `onMove` whenever the board pans, zooms or changes size on screen. */
export function observeBoardGeometry(board: PlaitBoard, onMove: () => void) {
  const viewportContainer = PlaitBoard.getViewportContainer(board);
  const sizes = new ResizeObserver(onMove);
  const viewBox = new MutationObserver(onMove);

  viewportContainer.addEventListener('scroll', onMove, { passive: true });
  window.addEventListener('resize', onMove);
  sizes.observe(PlaitBoard.getBoardContainer(board));
  viewBox.observe(PlaitBoard.getHost(board), { attributeFilter: ['viewBox', 'width', 'height', 'style'] });

  return () => {
    viewportContainer.removeEventListener('scroll', onMove);
    window.removeEventListener('resize', onMove);
    sizes.disconnect();
    viewBox.disconnect();
  };
}
