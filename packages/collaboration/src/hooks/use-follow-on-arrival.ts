import { useRef } from 'react';
import { useOthersListener, useRoom } from '@liveblocks/react';
import { readPresence } from '../presence';

export function useFollowOnArrival(setFollowing: (talk: number) => void): void {
  const room = useRoom();
  const knownTalks = useRef(new Set<number>());

  useOthersListener((event) => {
    if (event.type !== 'enter' && event.type !== 'update') return;
    const talk = readPresence(event.user.presence).presenting?.startedAt;
    if (talk === undefined || knownTalks.current.has(talk)) return;
    knownTalks.current.add(talk);
    const { following, presenting } = room.getPresence();
    if (event.type === 'enter' && !following && !presenting) setFollowing(talk);
  });
}
