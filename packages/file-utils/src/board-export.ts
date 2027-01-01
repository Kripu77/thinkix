import {
  PlaitBoard,
  PlaitElement,
  depthFirstRecursion,
  getRectangleByElements,
  getSelectedElements,
  getViewBox,
  toSvgData,
} from '@plait/core';
import { getFontEmbedCSS } from 'html-to-image';
import {
  DEFAULT_BOARD_BACKGROUND,
  getBoardThemeMode,
  getGridColors,
  renderGridMarkup,
  type BoardBackground,
  type GridFrame,
} from '@thinkix/shared';
import { getMembers } from '@thinkix/plait-utils';
import { sanitizeFileName } from './board-file';
import { download } from './filesystem';
import { encodePhoto } from './encode-photo';
import { CARD_WIDTH, chooseFrame, isTouching } from './picture-frame';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const EXPORT_PADDING = 20;
const EXPORT_SCALE = 4;
const MAX_CANVAS_SIDE = 16_384;
const MAX_CANVAS_AREA = 67_108_864;
const EMPTY_BOARD_FRAME: GridFrame = { x: 0, y: 0, width: 1200, height: 800 };

interface Crop {
  frame: GridFrame;
  elements: PlaitElement[];
}

interface BoardWithGrid extends PlaitBoard {
  getGridConfig?: () => BoardBackground;
}

function getBackground(board: BoardWithGrid) {
  const config = board.getGridConfig?.() ?? DEFAULT_BOARD_BACKGROUND;
  const theme = getBoardThemeMode(board.theme);
  return { config, theme, color: getGridColors(config.type, theme).background };
}

async function assertImagesLoad(roots: Element[]): Promise<void> {
  const images = roots.flatMap((root) => [
    ...root.querySelectorAll<HTMLImageElement>('img[src]'),
  ]);
  const loaded = await Promise.all(
    images.map((image) => fetch(image.src).then((response) => response.ok, () => false)),
  );
  if (loaded.includes(false)) {
    throw new Error('An image on this board can no longer be loaded. Remove it and export again.');
  }
}

function getSelectedWithContents(board: PlaitBoard): PlaitElement[] {
  const selected = getSelectedElements(board);
  return [...new Set([...selected, ...getMembers(board.children, selected)])];
}

async function renderSelection(board: PlaitBoard): Promise<string> {
  const elements = getSelectedWithContents(board);
  await assertImagesLoad(
    elements.length > 0 ? elements.map(PlaitElement.getElementG) : [PlaitBoard.getHost(board)],
  );
  return renderElements(board, elements);
}

function renderElements(board: PlaitBoard, elements: PlaitElement[]): Promise<string> {
  return toSvgData(board, {
    elements: elements.length > 0 ? elements : undefined,
    padding: EXPORT_PADDING,
    inlineStyleClassNames: '.plait-text-container',
    styleNames: ['position'],
  });
}

function getEmptyBoardFrame(board: PlaitBoard): GridFrame {
  const { x, y, width, height } = getViewBox(board);
  return width > 0 && height > 0 ? { x, y, width, height } : EMPTY_BOARD_FRAME;
}

// getFontEmbedCSS finds no fonts inside an SVG.
function embedFonts(svg: Element): Promise<string> {
  const texts = document.createElement('div');
  texts.append(...[...svg.querySelectorAll('.plait-text-container')].map((text) => document.importNode(text, true)));
  return getFontEmbedCSS(texts);
}

async function renderBoardSvg(board: PlaitBoard, includeBackground: boolean, crop?: Crop) {
  const isEmpty = board.children.length === 0;
  const render = () => (crop ? renderElements(board, crop.elements) : renderSelection(board));
  const source = isEmpty ? '<svg xmlns="http://www.w3.org/2000/svg"/>' : await render();
  const svg = new DOMParser().parseFromString(source, 'image/svg+xml').documentElement;

  const [x, y, width, height] = (svg.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number);
  const frame = crop?.frame ?? (isEmpty ? getEmptyBoardFrame(board) : { x, y, width, height });
  svg.setAttribute('viewBox', `${frame.x} ${frame.y} ${frame.width} ${frame.height}`);
  svg.setAttribute('width', `${frame.width}`);
  svg.setAttribute('height', `${frame.height}`);
  svg.removeAttribute('style');

  const { config, theme, color } = getBackground(board);
  const backdrop = includeBackground
    ? `<rect x="${frame.x}" y="${frame.y}" width="${frame.width}" height="${frame.height}" fill="${color}"/>`
    : '';
  svg.insertAdjacentHTML('afterbegin', backdrop + renderGridMarkup(config, theme, frame));

  if (!isEmpty) {
    const page = getComputedStyle(PlaitBoard.getHost(board));
    const inherited = `color:${page.color};--board-font:${page.getPropertyValue('--board-font')}`;
    const style = document.createElementNS(SVG_NAMESPACE, 'style');
    style.textContent = `:root{${inherited}}${await embedFonts(svg)}`;
    svg.prepend(style);
  }

  return { markup: new XMLSerializer().serializeToString(svg), frame };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('The board could not be drawn as an image.'));
    image.src = src;
  });
}

function drawOnCanvas(image: HTMLImageElement, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(width));
  canvas.height = Math.max(1, Math.floor(height));
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

const toImage = (markup: string) => loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`);

async function rasterize(
  board: PlaitBoard,
  includeBackground: boolean,
  mimeType: 'image/png' | 'image/jpeg',
): Promise<Blob> {
  const { markup, frame } = await renderBoardSvg(board, includeBackground);
  const image = await toImage(markup);
  const scale = Math.min(
    EXPORT_SCALE,
    MAX_CANVAS_SIDE / frame.width,
    MAX_CANVAS_SIDE / frame.height,
    Math.sqrt(MAX_CANVAS_AREA / (frame.width * frame.height)),
  );

  const canvas = drawOnCanvas(image, frame.width * scale, frame.height * scale);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mimeType));
  if (!blob?.size) throw new Error('The board is too large to export as an image. Try SVG instead.');
  return blob;
}

export async function exportAsSvg(board: PlaitBoard, name = 'board'): Promise<void> {
  const includeBackground = getBackground(board).color !== '#ffffff';
  const { markup } = await renderBoardSvg(board, includeBackground);
  download(new Blob([markup], { type: 'image/svg+xml' }), `${sanitizeFileName(name)}.svg`);
}

export async function exportAsPng(
  board: PlaitBoard,
  transparent: boolean,
  name = 'board',
): Promise<void> {
  const isPaper = ['blueprint', 'ruled'].includes(getBackground(board).config.type);
  const blob = await rasterize(board, !transparent || isPaper, 'image/png');
  download(blob, `${sanitizeFileName(name)}.png`);
}

export async function exportAsJpg(board: PlaitBoard, name = 'board'): Promise<void> {
  download(await rasterize(board, true, 'image/jpeg'), `${sanitizeFileName(name)}.jpg`);
}

function getWithBranches(board: PlaitBoard, elements: PlaitElement[]): PlaitElement[] {
  const found: PlaitElement[] = [];
  for (const element of elements) {
    depthFirstRecursion(element, (node) => found.push(node), (node) => board.isRecursion(node));
  }
  return found;
}

const getAreas = (board: PlaitBoard) => board.children.map((element) => ({ element, area: getRectangleByElements(board, [element], true) }));

export const findPictureFrame = (board: PlaitBoard, lastView: GridFrame) =>
  chooseFrame(getAreas(board).map(({ area }) => area), lastView);

export async function drawBoardPicture(board: PlaitBoard, lastView: GridFrame) {
  const shapes = getAreas(board);
  const frame = chooseFrame(shapes.map(({ area }) => area), lastView);
  const elements = shapes.filter(({ area }) => isTouching(area, frame)).map(({ element }) => element);
  const { markup } = await renderBoardSvg(board, true, { frame, elements: getWithBranches(board, elements) });
  const width = 2 * CARD_WIDTH;
  const blob = await encodePhoto(drawOnCanvas(await toImage(markup), width, (width * frame.height) / frame.width));
  return { blob, frame, paper: getBackground(board).color };
}
