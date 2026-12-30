import { RectangleClient, getRectangleByElements, type PlaitBoard } from '@plait/core';
import { drawShape, getStrokeColorByElement, type PlaitGeometry } from '@plait/draw';
import { getBackground } from '@thinkix/file-utils';
import { getFrameRect } from '@thinkix/plait-utils';
import { getBoardFillColors, getBoardThemeMode, getGridColors, type BoardThemeMode } from '@thinkix/shared';
import { BufferGeometry, CanvasTexture, Color, ExtrudeGeometry, Float32BufferAttribute, Shape, Texture } from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Floor } from './floors';
import { limitScale } from './sharp-area';

export const BLOCK_HEIGHT = 30;
const BLOCK_HEIGHT_RATIO = 0.4;
const SLAB_HEIGHT = 14;
// Level with its picture, a slab would flicker through it.
const SLAB_DROP = 0.5;
const SHADOW = { offset: 10, blur: 36, pixels: 1e6 };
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

function getOutline(board: PlaitBoard, block: PlaitGeometry): string {
  const rect = RectangleClient.getRectangleByPoints(block.points);
  const drawing = drawShape(board, rect, block.shape, CLEAN_FILL, { element: block });
  return drawing.querySelector('path')?.getAttribute('d') ?? '';
}

function toShapes(outline: string): Shape[] {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg"><path d="${outline}"/></svg>`;
  return new SVGLoader().parse(svg).paths.flatMap((path) => path.toShapes());
}

function extrude(outlines: Shape[], height: number, color: Color, top?: Color): BufferGeometry {
  const geometry = new ExtrudeGeometry(outlines, { depth: height, bevelEnabled: false, curveSegments: 6 });
  const normals = geometry.getAttribute('normal');
  const sides = Array.from({ length: normals.count }).flatMap((_, index) => {
    const isTop = Math.abs(normals.getZ(index)) > 0.5;
    if (isTop && top) return [top.r, top.g, top.b, 0];
    const light = 0.82 + 0.16 * normals.getY(index) - 0.14 * normals.getX(index);
    return [color.r * light, color.g * light, color.b * light, isTop ? 1 : 0];
  });
  geometry.setAttribute('side', new Float32BufferAttribute(sides, 4));
  return geometry;
}

function createBlock(board: PlaitBoard, block: PlaitGeometry, paper: string): BufferGeometry {
  const color = resolveColor(getStrokeColorByElement(board, block), paper).lerp(resolveColor(paper, paper), 0.35);
  const geometry = extrude(toShapes(getOutline(board, block)), getBlockHeight(block), color);
  if (!block.angle) return geometry;
  const [x, y] = RectangleClient.getCenterPoint(getRectangleByElements(board, [block], false));
  return geometry.translate(-x, -y, 0).rotateZ(block.angle).translate(x, y, 0);
}

export function getPaper(board: PlaitBoard, { frame }: Pick<Floor, 'frame'>): string {
  return frame ? getBoardFillColors(getBoardThemeMode(board.theme)).surface : getBackground(board).color;
}

function createSlab({ frame, area }: Floor, theme: BoardThemeMode, paper: string): BufferGeometry {
  const { x, y, width, height } = frame ? getFrameRect(frame) : area;
  const outline = new Shape().moveTo(x, y).lineTo(x + width, y).lineTo(x + width, y + height).lineTo(x, y + height);
  const edge = resolveColor(getGridColors('blank', theme).primary, paper);
  return extrude([outline], SLAB_HEIGHT, edge, resolveColor(paper, paper)).translate(0, 0, -SLAB_HEIGHT - SLAB_DROP);
}

export function createSolids(board: PlaitBoard, floor: Floor, theme: BoardThemeMode): BufferGeometry {
  const paper = getPaper(board, floor);
  const parts = [createSlab(floor, theme, paper), ...floor.blocks.map((block) => createBlock(board, block, paper))];
  const merged = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return merged;
}

export function createShadow(board: PlaitBoard, { area, blocks }: Floor): Texture {
  const scale = limitScale(area, 1, SHADOW.pixels);
  const sheet = document.createElement('canvas');
  sheet.width = Math.ceil(area.width * scale);
  sheet.height = Math.ceil(area.height * scale);
  const context = sheet.getContext('2d');
  if (!context || blocks.length === 0) return new Texture();
  // Drawn off the sheet, so only its shadow lands here.
  context.shadowOffsetX = sheet.width;
  context.shadowOffsetY = SHADOW.offset * scale;
  context.shadowBlur = SHADOW.blur * scale;
  context.shadowColor = '#000';
  for (const block of blocks) {
    const [x, y] = RectangleClient.getCenterPoint(RectangleClient.getRectangleByPoints(block.points));
    context.setTransform(scale, 0, 0, scale, -area.x * scale - sheet.width, -area.y * scale);
    context.translate(x, y);
    context.rotate(block.angle ?? 0);
    context.translate(-x, -y);
    context.fill(new Path2D(getOutline(board, block)));
  }
  const shadow = new CanvasTexture(sheet);
  shadow.flipY = false;
  return shadow;
}
