import type { Transition } from 'motion/react';

const isStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export const spring = (stiffness: number, damping: number): Transition =>
  isStill() ? { duration: 0 } : { type: 'spring', stiffness, damping };

export const SOFT: Transition = { type: 'spring', bounce: 0, duration: 0.68 };
export const GLIDE: Transition = { type: 'spring', bounce: 0, duration: 0.44 };
