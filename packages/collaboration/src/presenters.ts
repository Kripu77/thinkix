import type { Presenting } from './presence';
import { toUser } from './user-identity';

/** Someone else in the room who is presenting. One person with two tabs open is two connections. */
export interface Presenter {
  connectionId: number;
  name: string;
  color: string;
  presenting: Presenting;
}

interface Peer {
  connectionId: number;
  /** From the server, so nobody can claim it. */
  id?: string;
  name?: string | null;
  presenting?: Presenting | null;
}

/** The newest first, because that is the one to follow. */
export function toPresenters(peers: readonly Peer[]): Presenter[] {
  return peers
    .flatMap(({ connectionId, id, name, presenting }) => {
      const user = toUser(id, name);
      return user && presenting ? [{ connectionId, name: user.name, color: user.color, presenting }] : [];
    })
    .sort((a, b) => b.presenting.startedAt - a.presenting.startedAt || a.connectionId - b.connectionId);
}
