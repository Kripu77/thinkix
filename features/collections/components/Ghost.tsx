import { animate, useMotionValue, useReducedMotion, useSpring, useTransform, useVelocity } from 'motion/react';
import * as m from 'motion/react-m';
import { useEffect, useState, type RefObject } from 'react';
import { cn } from '@thinkix/ui';
import { spring } from '@thinkix/ui/lib/spring';
import { findPicture } from '../flight';
import { Picture } from './BoardPicture';

const WIDTH = 172;
const SHEETS = 3;
const FOLLOW = { stiffness: 900, damping: 60 };

export interface Lifted {
  ids: string[];
  from: DOMRect;
  pointer: { x: number; y: number };
  target?: DOMRect;
  isDropped?: boolean;
}

interface GhostProps {
  lifted: Lifted;
  isOver: RefObject<boolean>;
  onGone: () => void;
}

export function Ghost({ lifted: { ids, from, pointer, target, isDropped }, isOver, onGone }: GhostProps) {
  const x = useSpring(from.x, FOLLOW);
  const y = useSpring(from.y, FOLLOW);
  const scale = useSpring(from.width / WIDTH, FOLLOW);
  const opacity = useMotionValue(1);
  const rotate = useTransform(useVelocity(x), [-1500, 0, 1500], [-9, 0, 9]);
  const isStill = useReducedMotion();
  const [pictures] = useState(() => ids.slice(0, SHEETS).map(findPicture));

  useEffect(() => {
    if (isDropped) return;
    const follow = ({ clientX, clientY }: { clientX: number; clientY: number }) => {
      const move = isStill ? 'jump' : 'set';
      scale[move](isOver.current ? 0.5 : 1);
      x[move](clientX + (isOver.current ? 10 : -86));
      y[move](clientY + (isOver.current ? 14 : -40));
    };
    follow({ clientX: pointer.x, clientY: pointer.y });
    window.addEventListener('pointermove', follow);
    return () => window.removeEventListener('pointermove', follow);
  }, [isDropped, isOver, isStill, pointer, scale, x, y]);

  useEffect(() => {
    if (!isDropped) return;
    if (isStill) return onGone();
    const goal = target ? { x: target.x + target.width / 2 - 26, y: target.y + target.height / 2 - 16, scale: 0.3 } : { x: from.x, y: from.y, scale: from.width / WIDTH };
    x.set(goal.x);
    y.set(goal.y);
    scale.set(goal.scale);
    const fading = animate(opacity, target ? 0 : 1, { ...spring(560, 41), duration: 0.21, type: 'tween', onComplete: onGone });
    return () => fading.stop();
  }, [from, isDropped, isStill, onGone, opacity, scale, target, x, y]);

  return (
    <m.div aria-hidden className="pointer-events-none fixed top-0 left-0 z-80 origin-top-left" style={{ x, y, scale, rotate, opacity, width: WIDTH }}>
      {pictures
        .map((picture, index) => (
          <Picture
            className={cn('absolute inset-x-0 top-0 aspect-16/10 rounded-lg shadow-menu', ['', 'translate-x-1.5 translate-y-1 rotate-4', 'translate-x-3 translate-y-2 rotate-8'][index])}
            key={index}
            src={picture}
          />
        ))
        .reverse()}
      {ids.length > 1 && (
        <span className="absolute -top-2 left-40 grid h-6 min-w-6 place-items-center rounded-full bg-spark px-1.5 text-xs font-semibold text-background">{ids.length}</span>
      )}
    </m.div>
  );
}
