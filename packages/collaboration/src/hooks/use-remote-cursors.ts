'use client';

import { useState } from 'react';
import { useOthers } from '@liveblocks/react';
import { trackRemoteCursors, type RemoteCursors } from '../remote-cursors';

const NO_CURSORS: RemoteCursors = new Map();

export function useRemoteCursors(): RemoteCursors {
  const others = useOthers();
  const [tracked, setTracked] = useState(() => ({ others, cursors: trackRemoteCursors(NO_CURSORS, others, Date.now()) }));

  if (tracked.others !== others) {
    // eslint-disable-next-line react-hooks/purity -- the arrival time is what makes a cursor idle later
    setTracked({ others, cursors: trackRemoteCursors(tracked.cursors, others, Date.now()) });
  }

  return tracked.cursors;
}
