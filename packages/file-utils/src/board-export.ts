import { PlaitBoard, PlaitElement, getSelectedElements, getViewBox, toSvgData } from '@plait/core';
import { getFontEmbedCSS } from 'html-to-image';
import {
  DEFAULT_BOARD_BACKGROUND,
  getBoardThemeMode,
  getGridColors,
  renderGridMarkup,
  type BoardBackground,
  type GridFrame,
} from '@thinkix/shared';
import { getMembers, isFrame } from '@thinkix/frames';
import { sanitizeFileName } from './board-file';
import { download } from './filesystem';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const EXPORT_PADDING = 20;
const EXPORT_SCALE = 4;
const MAX_CANVAS_SIDE = 16_384;
const MAX_CANVAS_AREA = 67_108_864;
const EMPTY_BOARD_FRAME: GridFrame = { x: 0, y: 0, width: 1200, height: 800 };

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

/** Selecting a frame does not select what is in it. */
function getSelectedWithContents(board: PlaitBoard): PlaitElement[] {
  const selected = getSelectedElements(board);
  const frameIds = new Set(selected.filter(isFrame).map(({ id }) => id));
  return [...new Set([...selected, ...getMembers(board.children, frameIds)])];
}

async function renderElements(board: PlaitBoard): Promise<string> {
  const elements = getSelectedWithContents(board);
  // Plait never settles when an image fails to load, so check them first.
  await assertImagesLoad(
    elements.length > 0 ? elements.map(PlaitElement.getElementG) : [PlaitBoard.getHost(board)],
  );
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

async function renderBoardSvg(board: PlaitBoard, includeBackground: boolean) {
  const isEmpty = board.children.length === 0;
  const source = isEmpty ? '<svg xmlns="http://www.w3.org/2000/svg"/>' : await renderElements(board);
  const svg = new DOMParser().parseFromString(source, 'image/svg+xml').documentElement;

  const [x, y, width, height] = (svg.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number);
  const frame = isEmpty ? getEmptyBoardFrame(board) : { x, y, width, height };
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

async function rasterize(
  board: PlaitBoard,
  includeBackground: boolean,
  mimeType: 'image/png' | 'image/jpeg',
): Promise<Blob> {
  const { markup, frame } = await renderBoardSvg(board, includeBackground);
  const image = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`);
  const scale = Math.min(
    EXPORT_SCALE,
    MAX_CANVAS_SIDE / frame.width,
    MAX_CANVAS_SIDE / frame.height,
    Math.sqrt(MAX_CANVAS_AREA / (frame.width * frame.height)),
  );

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(frame.width * scale));
  canvas.height = Math.max(1, Math.floor(frame.height * scale));
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);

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
