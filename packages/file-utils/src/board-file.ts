import { DEFAULT_FONT_FAMILY, measureElement } from '@plait/common';
import type {
  PlaitBoard,
  PlaitElement,
  PlaitPluginElementContext,
  PlaitTheme,
  Viewport,
} from '@plait/core';
import { fileOpen, fileSave } from 'browser-fs-access';
import { hasUnsafeUrl, isBoardThemeMode, isPoint, isRecord, isTopLevelElement } from '@thinkix/shared';
import { isAbortError } from './filesystem';

export const FILE_EXTENSION = 'thinkix';
export const MIME_TYPE = 'application/json';
const FILE_VERSION = 1;
const PLAIT_FONT_SIZE = 14;
const BOARD_EXTENSIONS = [`.${FILE_EXTENSION}`, '.excalidraw', '.json'];
const EXCALIDRAW_TYPES: unknown[] = ['excalidraw', 'excalidraw/clipboard'];

interface BoardFile {
  type: 'thinkix';
  version: number;
  source: 'web';
  elements: PlaitElement[];
  viewport: Viewport;
  theme?: PlaitTheme;
}

interface BoardContents extends Pick<BoardFile, 'elements' | 'theme'> {
  changes: string[];
  isSketchy: boolean;
}

export const isBoardFileName = (name: string): boolean =>
  BOARD_EXTENSIONS.some((extension) => name.toLowerCase().endsWith(extension));

function parseViewport(value: unknown): Viewport {
  const { zoom, origination } = isRecord(value) ? value : {};
  return {
    zoom: typeof zoom === 'number' && Number.isFinite(zoom) && zoom > 0 ? zoom : 1,
    ...(isPoint(origination) && { origination: origination as Viewport['origination'] }),
  };
}

function parseJson(contents: string): unknown {
  try {
    return JSON.parse(contents);
  } catch {
    throw new Error('This file is not valid JSON.');
  }
}

function checkElements(elements: unknown[]): asserts elements is PlaitElement[] {
  if (!elements.every(isTopLevelElement)) {
    throw new Error('This board file is damaged: some elements are not valid.');
  }
  if (hasUnsafeUrl(elements)) {
    throw new Error('This board file contains an unsafe link, so it was not opened.');
  }
}

function readBoard(data: unknown): BoardFile {
  if (!isRecord(data) || data.type !== 'thinkix' || !Array.isArray(data.elements)) {
    throw new Error('This is not a Thinkix or Excalidraw file.');
  }
  checkElements(data.elements);
  const theme = data.theme as PlaitTheme | undefined;
  return {
    type: 'thinkix',
    version: FILE_VERSION,
    source: 'web',
    elements: data.elements,
    viewport: parseViewport(data.viewport),
    ...(isBoardThemeMode(theme?.themeColorMode) && { theme }),
  };
}

export const parseBoardFile = (contents: string): BoardFile => readBoard(parseJson(contents));

export function sanitizeFileName(name: string): string {
  return name.replace(/[^\p{L}\p{M}\p{N}_\-\s]/gu, '').trim() || 'board';
}

export function serializeBoard(board: Pick<PlaitBoard, 'children' | 'viewport' | 'theme'>): string {
  const file: BoardFile = {
    type: 'thinkix',
    version: FILE_VERSION,
    source: 'web',
    elements: board.children,
    viewport: board.viewport,
    theme: board.theme,
  };
  return JSON.stringify(file, null, 2);
}

export async function saveBoardToFile(board: PlaitBoard, name = 'board'): Promise<boolean> {
  try {
    await fileSave(new Blob([serializeBoard(board)], { type: MIME_TYPE }), {
      fileName: `${sanitizeFileName(name)}.${FILE_EXTENSION}`,
      description: 'Thinkix Board',
      extensions: [`.${FILE_EXTENSION}`],
    });
    return true;
  } catch (error) {
    if (isAbortError(error)) return false;
    throw error;
  }
}

export function canDraw(board: PlaitBoard, element: PlaitElement): boolean {
  try {
    board.drawElement({ element } as PlaitPluginElementContext);
    return true;
  } catch {
    return false;
  }
}

async function readExcalidraw(board: PlaitBoard, data: unknown, isHanddrawn: boolean): Promise<BoardContents> {
  const { convertExcalidraw } = await import('@thinkix/excalidraw-to-thinkix');
  // Text is measured to fit, so the fonts have to be there.
  await document.fonts?.ready;
  const font = { fontSize: PLAIT_FONT_SIZE, fontFamily: DEFAULT_FONT_FAMILY };
  const drawing = await convertExcalidraw(data, (text, width) => measureElement(board, text, font, width), isHanddrawn);
  checkElements(drawing.elements);
  return drawing;
}

export const isCopiedExcalidraw = (text: string): boolean => /^\s*\{\s*"type":\s*"excalidraw/.test(text);

export async function readBoardFile(board: PlaitBoard, contents: string, isHanddrawn: boolean): Promise<BoardContents> {
  const data = parseJson(contents);
  const isExcalidraw = isRecord(data) && EXCALIDRAW_TYPES.includes(data.type);
  const read = isExcalidraw ? await readExcalidraw(board, data, isHanddrawn) : { ...readBoard(data), changes: [], isSketchy: false };
  if (!read.elements.every((element) => canDraw(board, element))) {
    throw new Error('This board file contains an element Thinkix cannot draw.');
  }
  return read;
}

export async function loadBoardFromFile(
  board: PlaitBoard,
  isHanddrawn: boolean,
): Promise<(BoardContents & { name: string }) | null> {
  try {
    const file = await fileOpen({
      description: 'Thinkix and Excalidraw files',
      extensions: BOARD_EXTENSIONS,
      mimeTypes: [MIME_TYPE],
    });
    return { ...(await readBoardFile(board, await file.text(), isHanddrawn)), name: file.name.replace(/\.[^.]+$/, '') };
  } catch (error) {
    if (isAbortError(error)) return null;
    throw error;
  }
}
