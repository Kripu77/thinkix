import { RectangleClient, getRectangleByElements, type PlaitBoard } from '@plait/core';
import { drawShape, getStrokeColorByElement, type PlaitGeometry } from '@plait/draw';
import { getBackground } from '@thinkix/file-utils';
import { getFrameRect } from '@thinkix/plait-utils';
import { getBoardFillColors, getBoardThemeMode, getGridColors, type BoardThemeMode } from '@thinkix/shared';
import { BufferAttribute, BufferGeometry, Color, ExtrudeGeometry, Shape } from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Floor } from './floors';

export const BLOCK_HEIGHT = 14;
const BLOCK_HEIGHT_RATIO = 0.3;
const SLAB_HEIGHT = 4;
const CLEAN_FILL = { roughness: 0, fill: '#000', fillStyle: 'solid' };

const canvas = document.createElement('canvas');
canvas.width = 1;
canvas.height = 1;
const pixel = canvas.getContext('2d', { willReadFrequently: true });

export function resolveColor(css: string, paper: string): Color {
  if (!pixel) return new Color(paper);
  for (const color of [paper, css]) {
    pixel.fillStyle = color;
    pixel.fillRect(0, 0, 1, 1);
  }
  const [red, green, blue] = pixel.getImageData(0, 0, 1, 1).data;
  return new Color(red / 255, green / 255, blue / 255);
}

export function getBlockHeight({ points }: PlaitGeometry): number {
  const { width, height } = RectangleClient.getRectangleByPoints(points);
  return Math.min(BLOCK_HEIGHT, Math.min(width, height) * BLOCK_HEIGHT_RATIO);
}

function getOutlines(board: PlaitBoard, block: PlaitGeometry): Shape[] {
  const rect = RectangleClient.getRectangleByPoints(block.points);
  const drawing = drawShape(board, rect, block.shape, CLEAN_FILL, { element: block });
  const [outline] = drawing.querySelectorAll('path');
  if (!outline) return [];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg"><path d="${outline.getAttribute('d')}"/></svg>`;
  return new SVGLoader().parse(svg).paths.flatMap((path) => path.toShapes());
}

function extrude(outlines: Shape[], height: number, color: Color): BufferGeometry {
  const geometry = new ExtrudeGeometry(outlines, { depth: height, bevelEnabled: false, curveSegments: 6 });
  const normals = geometry.getAttribute('normal');
  const sides = new Float32Array(normals.count * 4);
  for (let index = 0; index < normals.count; index++) {
    const isTop = Math.abs(normals.getZ(index)) > 0.5;
    const light = 0.86 + 0.1 * normals.getY(index) - 0.06 * normals.getX(index);
    sides.set([color.r * light, color.g * light, color.b * light, isTop ? 1 : 0], index * 4);
  }
  geometry.setAttribute('side', new BufferAttribute(sides, 4));
  return geometry;
}

function createBlock(board: PlaitBoard, block: PlaitGeometry, paper: string): BufferGeometry {
  const color = resolveColor(getStrokeColorByElement(board, block), paper).lerp(resolveColor(paper, paper), 0.35);
  const geometry = extrude(getOutlines(board, block), getBlockHeight(block), color);
  if (!block.angle) return geometry;
  const [x, y] = RectangleClient.getCenterPoint(getRectangleByElements(board, [block], false));
  return geometry.translate(-x, -y, 0).rotateZ(block.angle).translate(x, y, 0);
}

export function getPaper(board: PlaitBoard, { frame }: Pick<Floor, 'frame'>): string {
  return frame ? getBoardFillColors(getBoardThemeMode(board.theme)).surface : getBackground(board).color;
}

function createSlab(floor: Floor, theme: BoardThemeMode, paper: string): BufferGeometry[] {
  if (!floor.frame) return [];
  const { x, y, width, height } = getFrameRect(floor.frame);
  const outline = new Shape().moveTo(x, y).lineTo(x + width, y).lineTo(x + width, y + height).lineTo(x, y + height);
  const edge = resolveColor(getGridColors('blank', theme).primary, paper);
  return [extrude([outline], SLAB_HEIGHT, edge).translate(0, 0, -SLAB_HEIGHT)];
}

export function createSolids(board: PlaitBoard, floor: Floor, theme: BoardThemeMode): BufferGeometry | null {
  const paper = getPaper(board, floor);
  const parts = [...createSlab(floor, theme, paper), ...floor.blocks.map((block) => createBlock(board, block, paper))];
  if (parts.length === 0) return null;
  const merged = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return merged;
}
