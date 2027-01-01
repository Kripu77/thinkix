'use client';

import { useEffect, useState } from 'react';
import { Board, Wrapper, useBoard } from '@plait-board/react-board';
import { PlaitBoard } from '@plait/core';
import { syncElementsForBoardTheme } from '@thinkix/board-tools/elements/theme-elements';
import { drawBoardPicture } from '@thinkix/file-utils';
import { getBoardThemeMode } from '@thinkix/shared';
import { readBoardToDraw, savePicture, useOldPictures, type BoardToDraw } from '@thinkix/storage';
import { PREVIEW_OPTIONS, PREVIEW_PLUGINS } from '@/features/board/components/BoardPreview';
import { ReleaseElements } from '@/features/board/components/ReleaseElements';
import { loadBoardFonts } from '@/features/board/utils';
import { usePictureStore } from './picture-store';

const QUIET_MS = 2000;
const LONGEST_DRAW_MS = 10_000;

const waitForIdle = (signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const start = () => {
      if (!signal.aborted) resolve();
    };
    if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: QUIET_MS });
    else setTimeout(start);
  });

const isAtWork = () => document.visibilityState === 'hidden' || document.querySelector(':active') !== null;

async function waitForImages(board: PlaitBoard): Promise<void> {
  const images = [...PlaitBoard.getHost(board).querySelectorAll('img')];
  await Promise.all(images.map((image) => image.decode().catch(() => {})));
}

function DrawPicture({ toDraw, onDone }: { toDraw: BoardToDraw; onDone: () => void }) {
  const board = useBoard();

  useEffect(() => {
    const stop = new AbortController();
    const draw = async () => {
      await loadBoardFonts();
      await waitForImages(board);
      await waitForIdle(stop.signal);
      const { origination: [x, y] = [0, 0], zoom } = toDraw.viewport;
      const picture = await drawBoardPicture(board, { x, y, width: innerWidth / zoom, height: innerHeight / zoom });
      if (!stop.signal.aborted) await savePicture(toDraw, picture);
    };
    const giveUp = async (error: unknown) => {
      if (stop.signal.aborted) return;
      console.error('A board picture was not drawn:', error);
      await savePicture(toDraw);
    };
    const tooLong = new Promise((_, reject) => setTimeout(reject, LONGEST_DRAW_MS, new Error('It took too long')));
    void Promise.race([draw(), tooLong]).catch(giveUp).finally(() => !stop.signal.aborted && onDone());
    return () => stop.abort();
  }, [board, onDone, toDraw]);

  return null;
}

export function PictureMaker() {
  const oldIds = useOldPictures();
  const shownIds = usePictureStore((state) => state.shownIds);
  const [toDraw, setToDraw] = useState<BoardToDraw>();

  useEffect(() => {
    const nextId = oldIds?.find((id) => shownIds.has(id)) ?? oldIds?.[0];
    if (!nextId || toDraw) return;
    const stop = new AbortController();
    const readNext = async () => {
      if (isAtWork()) return wait();
      await waitForIdle(stop.signal);
      const board = await readBoardToDraw(nextId);
      if (!board || stop.signal.aborted) return;
      if (board.elements.length === 0) await savePicture(board);
      else setToDraw(board);
    };
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const wait = () => void timers.add(setTimeout(readNext, shownIds.has(nextId) ? 0 : QUIET_MS));
    wait();
    return () => {
      stop.abort();
      timers.forEach(clearTimeout);
    };
  }, [oldIds, shownIds, toDraw]);

  const [finish] = useState(() => () => setToDraw(undefined));
  if (!toDraw) return null;
  return (
    <div aria-hidden className="pointer-events-none fixed top-0 left-[200vw] h-[900px] w-[1440px]" inert>
      <Wrapper
        key={toDraw.id}
        options={PREVIEW_OPTIONS}
        plugins={PREVIEW_PLUGINS}
        theme={toDraw.theme}
        value={syncElementsForBoardTheme(toDraw.elements, getBoardThemeMode(toDraw.theme))}
      >
        <Board />
        <DrawPicture onDone={finish} toDraw={toDraw} />
        <ReleaseElements />
      </Wrapper>
    </div>
  );
}
