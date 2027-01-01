import { AnimatePresence, mix, useTransform } from 'motion/react';
import * as m from 'motion/react-m';
import { share } from '../flight';
import { useLibrary, type Box } from '../store';
import { BoardPicture, Picture } from './BoardPicture';

const toPercent = (from: number, to: number) => (at: number) => `calc(${mix(from, 0, at)}px + ${mix(0, to, at)}%)`;

function FlyingPicture({ boardId, from, picture }: { boardId: string; from: Box; picture?: string }) {
  const style = {
    left: useTransform(share, toPercent(from.x, 0)),
    top: useTransform(share, toPercent(from.y, 0)),
    width: useTransform(share, toPercent(from.width, 100)),
    height: useTransform(share, toPercent(from.height, 100)),
    borderRadius: useTransform(share, [0, 1], [12, 0]),
  };
  return (
    <m.div
      animate={{ opacity: 1 }}
      className="absolute z-70 overflow-hidden shadow-menu"
      exit={{ opacity: 0 }}
      initial={{ opacity: share.get() > 0.5 ? 0 : 1 }}
      style={style}
      transition={{ duration: 0.16 }}
    >
      {picture ? <Picture className="size-full" src={picture} /> : <BoardPicture boardId={boardId} className="size-full" />}
    </m.div>
  );
}

export function Flyer() {
  const flight = useLibrary((state) => state.flight);
  return (
    <AnimatePresence>
      {flight?.from && <FlyingPicture boardId={flight.boardId} from={flight.from} key={flight.boardId} picture={flight.picture} />}
    </AnimatePresence>
  );
}
