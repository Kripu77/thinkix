'use client';

import { useEffect, useState } from 'react';
import { useRoom } from '@liveblocks/react';
import { trackRemoteCursors, type RemoteCursors } from '../remote-cursors';

const NO_CURSORS: RemoteCursors = new Map();

/** Where the others point. A crowd sends hundreds of messages a second, so they are read once a frame. */
export function useRemoteCursors(): RemoteCursors {
  const room = useRoom();
  const [cursors, setCursors] = useState(NO_CURSORS);

  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      setCursors((previous) => trackRemoteCursors(previous, room.getOthers(), Date.now()));
    };
    const readSoon = () => {
      frame ||= requestAnimationFrame(read);
    };

    readSoon();
    const stopListening = room.subscribe('others', readSoon);
    return () => {
      stopListening();
      cancelAnimationFrame(frame);
    };
  }, [room]);

  return cursors;
}
