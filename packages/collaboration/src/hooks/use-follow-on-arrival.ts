import { useRef } from 'react';
import { useOthersListener, useRoom } from '@liveblocks/react';
import { readPresence } from '../presence';

/** Follows a talk that already ran when its presenter and this tab first saw each other. */
export function useFollowOnArrival(setFollowing: (talk: number) => void): void {
  const room = useRoom();
  const knownTalks = useRef(new Set<number>());

  useOthersListener((event) => {
    if (event.type !== 'enter' && event.type !== 'update') return;
    const talk = readPresence(event.user.presence).presenting?.startedAt;
    // A presenter who reconnects enters again.
    if (talk === undefined || knownTalks.current.has(talk)) return;
    knownTalks.current.add(talk);
    const { following, presenting } = room.getPresence();
    if (event.type === 'enter' && !following && !presenting) setFollowing(talk);
  });
}
