import type { GridType } from '@thinkix/shared';

export const CANVAS_MODE_LABELS: Record<GridType, string> = {
  blank: 'Focus',
  dot: 'Dots',
  square: 'Lines',
  blueprint: 'Blueprint',
  isometric: 'Isometric',
  ruled: 'Ruled',
};

export const CANVAS_MODE_ORDER: readonly GridType[] = [
  'blank',
  'isometric',
  'blueprint',
  'square',
  'ruled',
  'dot',
];

export function supportsMajorGrid(type: GridType): boolean {
  return type !== 'blank' && type !== 'dot';
}
