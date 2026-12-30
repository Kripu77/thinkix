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
import { getMembers } from '@thinkix/plait-utils';
import { sanitizeFileName } from './board-file';
import { download } from './filesystem';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const EXPORT_PADDING = 20;
const EXPORT_SCALE = 4;
const TEXT_BOX_STYLES = ['position', 'width', 'height', 'max-width', 'margin-left', 'align-content', 'color'];
const MAX_CANVAS_SIDE = 16_384;
const MAX_CANVAS_AREA = 67_108_864;
const EMPTY_BOARD_FRAME: GridFrame = { x: 0, y: 0, width: 1200, height: 800 };

interface BoardWithGrid extends PlaitBoard {
  getGridConfig?: () => BoardBackground;
}

export function getBackground(board: BoardWithGrid) {
  const config = board.getGridConfig?.() ?? DEFAULT_BOARD_BACKGROUND;
  const theme = getBoardThemeMode(board.theme);
  return { config, theme, color: getGridColors(config.type, theme).background };
}

async function haveImages(roots: Element[]): Promise<boolean> {
  const images = roots.flatMap((root) => [
    ...root.querySelectorAll<HTMLImageElement>('img[src]'),
  ]);
  const loaded = await Promise.all(
    images.map((image) => fetch(image.src).then((response) => response.ok, () => false)),
  );
  return !loaded.includes(false);
}

async function assertImagesLoad(roots: Element[]): Promise<void> {
  if (!(await haveImages(roots))) {
    throw new Error('An image on this board can no longer be loaded. Remove it and export again.');
  }
}

function getSelectedWithContents(board: PlaitBoard): PlaitElement[] {
  const selected = getSelectedElements(board);
  return [...new Set([...selected, ...getMembers(board.children, selected)])];
}

async function drawElements(board: PlaitBoard, elements?: PlaitElement[], styleNames = ['position']): Promise<Element> {
  const source =
    elements?.length === 0
      ? `<svg xmlns="${SVG_NAMESPACE}"/>`
      : await toSvgData(board, {
          elements,
          padding: EXPORT_PADDING,
          inlineStyleClassNames: '.plait-text-container',
          styleNames,
        });
  return new DOMParser().parseFromString(source, 'image/svg+xml').documentElement;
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

async function addPageStyle(board: PlaitBoard, svg: Element, rules = ''): Promise<void> {
  const page = getComputedStyle(PlaitBoard.getHost(board));
  const inherited = `color:${page.color};--board-font:${page.getPropertyValue('--board-font')}`;
  const style = document.createElementNS(SVG_NAMESPACE, 'style');
  style.textContent = `:root{${inherited}}${rules}${await embedFonts(svg)}`;
  svg.prepend(style);
}

async function renderBoardSvg(board: PlaitBoard, includeBackground: boolean) {
  const isEmpty = board.children.length === 0;
  const selected = getSelectedWithContents(board);
  const hasSelection = selected.length > 0;
  await assertImagesLoad(hasSelection ? selected.map(PlaitElement.getElementG) : [PlaitBoard.getHost(board)]);
  const svg = await drawElements(board, hasSelection || isEmpty ? selected : undefined);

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

  if (!isEmpty) await addPageStyle(board, svg);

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

function getBranches(element: PlaitElement): PlaitElement[] {
  return [element, ...(element.children ?? []).flatMap(getBranches)];
}

// The page may not show images from other sites, so never fetch one.
async function canDraw(element: PlaitElement): Promise<boolean> {
  const drawing = PlaitElement.getElementG(element);
  const images = [...drawing.querySelectorAll<HTMLImageElement>('img[src]')];
  const isShown = await Promise.all(images.map((image) => image.decode())).then(() => true, () => false);
  return isShown && haveImages([drawing]);
}

async function drawLoaded(board: PlaitBoard, elements: PlaitElement[]): Promise<Element> {
  const branches = elements.flatMap(getBranches);
  const isDrawn = await Promise.all(branches.map(canDraw));
  return drawElements(board, branches.filter((_, index) => isDrawn[index]), TEXT_BOX_STYLES);
}

const loadSvg = (svg: string) => loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);

export interface BoardPicture {
  elements: PlaitElement[];
  area: GridFrame;
  scale: number;
  hasGrid?: boolean;
}

export async function drawPictures(board: PlaitBoard, pictures: BoardPicture[]): Promise<HTMLCanvasElement[]> {
  const sheet = document.createElementNS(SVG_NAMESPACE, 'svg');
  const cells = pictures.map(({ area, scale }) => ({
    top: 0,
    width: Math.max(1, Math.round(area.width * scale)),
    height: Math.max(1, Math.round(area.height * scale)),
  }));
  cells.forEach((cell, index) => {
    const above = cells[index - 1];
    if (above) cell.top = above.top + above.height;
  });
  const last = cells.at(-1);
  if (!last) return [];
  sheet.setAttribute('width', `${Math.max(...cells.map(({ width }) => width))}`);
  sheet.setAttribute('height', `${last.top + last.height}`);

  const drawings = await Promise.all(pictures.map(({ elements }) => drawLoaded(board, elements)));
  const { config, theme } = getBackground(board);
  drawings.forEach((drawing, index) => {
    const { area, hasGrid } = pictures[index];
    const { x, y, width, height } = area;
    if (hasGrid) drawing.insertAdjacentHTML('afterbegin', renderGridMarkup(config, theme, area));
    const cell = cells[index];
    drawing.removeAttribute('style');
    drawing.setAttribute('viewBox', `${x} ${y} ${width} ${height}`);
    drawing.setAttribute('preserveAspectRatio', 'none');
    drawing.setAttribute('y', `${cell.top}`);
    drawing.setAttribute('width', `${cell.width}`);
    drawing.setAttribute('height', `${cell.height}`);
    sheet.append(drawing);
  });
  await addPageStyle(board, sheet, 'foreignObject{overflow:visible}');

  const image = await loadSvg(new XMLSerializer().serializeToString(sheet));
  return cells.map(({ top, width, height }) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d')?.drawImage(image, 0, top, width, height, 0, 0, width, height);
    return canvas;
  });
}

async function rasterize(
  board: PlaitBoard,
  includeBackground: boolean,
  mimeType: 'image/png' | 'image/jpeg',
): Promise<Blob> {
  const { markup, frame } = await renderBoardSvg(board, includeBackground);
  const image = await loadSvg(markup);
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
