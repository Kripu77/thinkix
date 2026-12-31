import { BasicShapes, FlowchartSymbols, type GeometryShapes } from '@plait/draw';
import type { StickyColorName } from '@thinkix/shared';
import type { NodeShape } from 'thinkix-dsl';

export interface Size {
  width: number;
  height: number;
}

export const SHAPES: Record<NodeShape, { kind: GeometryShapes; textWidth?: number; grow?: Partial<Size>; scale?: Size }> = {
  box: { kind: BasicShapes.roundRectangle },
  pill: { kind: FlowchartSymbols.terminal, grow: { width: 16 } },
  oval: { kind: BasicShapes.ellipse, scale: { width: 1.25, height: 1.35 } },
  diamond: { kind: BasicShapes.diamond, textWidth: 136, grow: { width: -20, height: -8 }, scale: { width: 2, height: 2 } },
  database: { kind: FlowchartSymbols.database, grow: { height: 28 } },
  document: { kind: FlowchartSymbols.document, grow: { height: 16 } },
  cloud: { kind: BasicShapes.cloud, scale: { width: 1.4, height: 1.7 } },
  hexagon: { kind: FlowchartSymbols.preparation, grow: { width: 32 } },
};

export const TINTS: Record<StickyColorName, { fill: string; strokeColor: string }> = {
  yellow: { fill: 'rgba(234, 179, 8, 0.16)', strokeColor: '#ca8a04' },
  blue: { fill: 'rgba(59, 130, 246, 0.14)', strokeColor: '#3b82f6' },
  green: { fill: 'rgba(16, 185, 129, 0.14)', strokeColor: '#10b981' },
  pink: { fill: 'rgba(236, 72, 153, 0.13)', strokeColor: '#ec4899' },
  purple: { fill: 'rgba(139, 92, 246, 0.15)', strokeColor: '#8b5cf6' },
  orange: { fill: 'rgba(249, 115, 22, 0.14)', strokeColor: '#f97316' },
};

export const SHAPE_NAMES = Object.keys(SHAPES) as NodeShape[];

export function getShapeKind(name: string): GeometryShapes | undefined {
  const known = SHAPE_NAMES.find((shape) => shape === name);
  return known && SHAPES[known].kind;
}

export const getShapeName = (kind: string) => SHAPE_NAMES.find((name) => SHAPES[name].kind === kind);
