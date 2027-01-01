import { useState } from 'react';
import { AnimatePresence, mix, useTransform } from 'motion/react';
import * as m from 'motion/react-m';
import { useLanding, type Landing } from '@thinkix/storage/pictures';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { getCamera } from '@/features/board/utils/camera';
import { share } from '../flight';
import { useLibrary, type Box, type Flight } from '../store';
import { BoardPicture, Picture } from './BoardPicture';

const toPercent = (from: number, to: number) => (at: number) => `calc(${mix(from, 0, at)}px + ${mix(0, to, at)}%)`;
const toPixels = (from: number, to?: number) => (at: number) => (to === undefined ? `${from}%` : `calc(${mix(from, 0, at)}% + ${mix(0, to, at)}px)`);

// Where the live board shows what is in the picture.
function findPlace({ frame, viewport: { zoom, origination } }: Landing): Box {
  const { clientWidth, clientHeight } = document.querySelector('[data-library]')!;
  const [width, height] = [frame.width * zoom, frame.height * zoom];
  if (!origination) return { x: (clientWidth - width) / 2, y: (clientHeight - height) / 2, width, height };
  return { x: (frame.x - origination[0]) * zoom, y: (frame.y - origination[1]) * zoom, width, height };
}

function useOpenCamera(boardId: string) {
  const { board, state } = useBoardState();
  const [camera] = useState(() => (board && state.currentBoardId === boardId ? getCamera(board) : undefined));
  return camera;
}

function FlyingPicture({ boardId, from, picture, landing }: Flight & { from: Box }) {
  const camera = useOpenCamera(boardId);
  const stored = useLanding(boardId);
  const target = landing ?? (stored && { ...stored, viewport: camera ?? stored.viewport });
  const place = target && findPlace(target);
  const sheet = {
    left: useTransform(share, toPercent(from.x, 0)),
    top: useTransform(share, toPercent(from.y, 0)),
    width: useTransform(share, toPercent(from.width, 100)),
    height: useTransform(share, toPercent(from.height, 100)),
    borderRadius: useTransform(share, [0, 1], [12, 0]),
    backgroundColor: target?.paper,
  };
  const drawing = {
    left: useTransform(share, toPixels(0, place?.x)),
    top: useTransform(share, toPixels(0, place?.y)),
    width: useTransform(share, toPixels(100, place?.width)),
    height: useTransform(share, toPixels(100, place?.height)),
  };
  return (
    <m.div
      animate={{ opacity: 1 }}
      className="absolute z-70 overflow-hidden bg-card shadow-menu"
      data-flyer
      exit={{ opacity: 0 }}
      initial={{ opacity: share.get() > 0.5 ? 0 : 1 }}
      style={sheet}
      transition={{ duration: 0.16 }}
    >
      <m.div className="absolute" style={drawing}>
        {picture ? <Picture className="size-full" src={picture} /> : <BoardPicture boardId={boardId} />}
      </m.div>
    </m.div>
  );
}

export function Flyer() {
  const flight = useLibrary((state) => state.flight);
  return <AnimatePresence>{flight?.from && <FlyingPicture {...flight} from={flight.from} key={flight.boardId} />}</AnimatePresence>;
}
