import type { Presenting } from './presence';
import { toUser } from './user-identity';

/**
 * Someone else in the room who is presenting. `presenting.startedAt` names their talk: it outlives a lost
 * connection, and tells apart two tabs of one person.
 */
export interface Presenter {
  connectionId: number;
  name: string;
  color: string;
  presenting: Presenting;
}

export interface Peer {
  connectionId: number;
  /** From the server, so nobody can claim it. */
  id?: string;
  name?: string | null;
  presenting?: Presenting | null;
}

/** The newest talk first, because that is the one to follow, and for one talk the connection that joined last. */
export function toPresenters(peers: readonly Peer[]): Presenter[] {
  return peers
    .flatMap(({ connectionId, id, name, presenting }) => {
      const user = toUser(id, name);
      return user && presenting ? [{ connectionId, name: user.name, color: user.color, presenting }] : [];
    })
    .sort((a, b) => b.presenting.startedAt - a.presenting.startedAt || b.connectionId - a.connectionId);
}
