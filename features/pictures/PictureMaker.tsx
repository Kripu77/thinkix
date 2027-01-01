'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { isStorageFull, readBoardToDraw, savePicture, useOldPictures, type BoardToDraw } from '@thinkix/storage/pictures';
import { usePictureStore } from './picture-store';
import { QUIET_MS, waitForIdle } from './wait-for-idle';

const DrawPicture = dynamic(() => import('./DrawPicture').then((mod) => mod.DrawPicture), { ssr: false });

const isAtWork = () => document.visibilityState === 'hidden' || document.querySelector(':active') !== null;

export function PictureMaker() {
  const oldIds = useOldPictures();
  const shownIds = usePictureStore((state) => state.shownIds);
  const [toDraw, setToDraw] = useState<BoardToDraw>();

  useEffect(() => {
    const nextId = oldIds?.find((id) => shownIds.has(id)) ?? oldIds?.[0];
    if (!nextId || toDraw || isStorageFull()) return;
    const stop = new AbortController();
    const readNext = async () => {
      await waitForIdle(stop.signal);
      const board = await readBoardToDraw(nextId);
      if (!board || stop.signal.aborted) return;
      if (isAtWork()) return wait(QUIET_MS);
      if (!board.elements?.length) await savePicture(board);
      else setToDraw(board);
    };
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const wait = (ms: number) => void timers.add(setTimeout(readNext, ms));
    wait(shownIds.has(nextId) ? 0 : QUIET_MS);
    return () => {
      stop.abort();
      timers.forEach(clearTimeout);
    };
  }, [oldIds, shownIds, toDraw]);

  const [finish] = useState(() => () => setToDraw(undefined));
  return toDraw && <DrawPicture key={toDraw.id} onDone={finish} toDraw={toDraw} />;
}
