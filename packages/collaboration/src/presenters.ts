import type { Presenting, RoomPresence } from './types';
import { toUser } from './user-identity';

/** Someone else in the room who is presenting. One person with two tabs open is two connections. */
export interface Presenter {
  connectionId: number;
  name: string;
  color: string;
  presenting: Presenting;
}

interface Peer extends Pick<RoomPresence, 'name' | 'presenting'> {
  /** From the server, so nobody can claim it. */
  id?: string;
}

function isPresenting(value: Presenting | null | undefined): value is Presenting {
  if (!value || !Number.isFinite(value.startedAt)) return false;
  return value.frameId === null || typeof value.frameId === 'string';
}

/** The newest first, because that is the one to follow. */
export function toPresenters(peers: readonly (readonly [connectionId: number, peer: Peer])[]): Presenter[] {
  return peers
    .flatMap(([connectionId, { id, name, presenting }]) => {
      const user = toUser(id, name);
      return user && isPresenting(presenting)
        ? [{ connectionId, name: user.name, color: user.color, presenting }]
        : [];
    })
    .sort((a, b) => b.presenting.startedAt - a.presenting.startedAt || a.connectionId - b.connectionId);
}
