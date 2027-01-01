import { DEFAULT_FILL } from '@plait/common';
import { INK } from '@thinkix/board-tools/elements/builders';
import { rgba } from '@thinkix/shared';
import type { Item } from './schema';

export const DEFAULT_INK = '#1e1e1e';
const NO_COLOR = 'transparent';
const HEX = /^#[\da-f]{6}$/i;

export const hasFill = ({ backgroundColor }: Item): boolean => backgroundColor !== NO_COLOR;

export function fade(color: string, opacity: number): string {
  if (opacity === 100 || color === NO_COLOR) return color;
  return HEX.test(color) ? rgba(color, opacity / 100) : `color-mix(in srgb, ${color} ${opacity}%, transparent)`;
}

export function getStroke({ strokeColor, opacity, strokeWidth, strokeStyle }: Item) {
  return { strokeColor: fade(strokeColor === DEFAULT_INK ? INK : strokeColor, opacity), strokeWidth, strokeStyle };
}

export function getFill(item: Item): string {
  return hasFill(item) ? fade(item.backgroundColor, item.opacity) : DEFAULT_FILL;
}
