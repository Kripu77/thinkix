import { Component, useEffect, type ReactNode } from 'react';
import { Board, Wrapper, useBoard } from '@plait-board/react-board';
import { PlaitBoard } from '@plait/core';
import { syncElementsForBoardTheme } from '@thinkix/board-tools/elements/theme-elements';
import { drawBoardPicture } from '@thinkix/file-utils';
import { getBoardThemeMode } from '@thinkix/shared';
import { savePicture, type BoardToDraw } from '@thinkix/storage/pictures';
import { PREVIEW_OPTIONS, PREVIEW_PLUGINS } from '@/features/board/components/BoardPreview';
import { ReleaseElements } from '@/features/board/components/ReleaseElements';
import { loadBoardFonts } from '@/features/board/utils';
import { waitForIdle } from './wait-for-idle';

const LONGEST_DRAW_MS = 10_000;

interface DrawPictureProps {
  toDraw: BoardToDraw;
  onDone: () => void;
}

async function waitForImages(board: PlaitBoard): Promise<void> {
  const images = [...PlaitBoard.getHost(board).querySelectorAll('img')];
  await Promise.all(images.map((image) => image.decode().catch(() => {})));
}

class DamagedBoard extends Component<{ children: ReactNode; onFound: () => void }, { isFound: boolean }> {
  state = { isFound: false };
  static getDerivedStateFromError = () => ({ isFound: true });
  componentDidCatch = () => this.props.onFound();
  render = () => !this.state.isFound && this.props.children;
}

function TakePicture({ toDraw, onDone }: DrawPictureProps) {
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

const Drawing = ({ toDraw, onDone }: DrawPictureProps) => (
  <div aria-hidden className="pointer-events-none fixed top-0 left-[200vw] h-[900px] w-[1440px]" inert>
    <Wrapper
      options={PREVIEW_OPTIONS}
      plugins={PREVIEW_PLUGINS}
      theme={toDraw.theme}
      value={syncElementsForBoardTheme(toDraw.elements, getBoardThemeMode(toDraw.theme))}
    >
      <Board />
      <TakePicture onDone={onDone} toDraw={toDraw} />
      <ReleaseElements />
    </Wrapper>
  </div>
);

export const DrawPicture = ({ toDraw, onDone }: DrawPictureProps) => (
  <DamagedBoard onFound={() => void savePicture(toDraw).finally(onDone)}>
    <Drawing onDone={onDone} toDraw={toDraw} />
  </DamagedBoard>
);
