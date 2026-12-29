import type {
  PlaitBoard,
  PlaitElement,
  PlaitPluginElementContext,
  PlaitTheme,
  Viewport,
} from '@plait/core';
import { fileOpen, fileSave } from 'browser-fs-access';
import { isBoardThemeMode } from '@thinkix/shared';
import { isAbortError } from './filesystem';

const FILE_EXTENSION = 'thinkix';
const MIME_TYPE = 'application/json';
const FILE_VERSION = 1;
const URL_KEYS = ['url', 'href', 'src'];
const EXECUTABLE_URL = /^(javascript|vbscript|data(?!:image\/)):/i;

interface BoardFile {
  type: 'thinkix';
  version: number;
  source: 'web';
  elements: PlaitElement[];
  viewport: Viewport;
  theme?: PlaitTheme;
}

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPoint(value: unknown): boolean {
  return Array.isArray(value) && value.length === 2 && value.every(Number.isFinite);
}

function isElement(value: unknown): value is PlaitElement {
  if (!isRecord(value) || typeof value.id !== 'string' || !value.id) return false;
  const { points, children } = value;
  return (
    (points === undefined || (Array.isArray(points) && points.every(isPoint))) &&
    (children === undefined || (Array.isArray(children) && children.every(isElement)))
  );
}

function isTopLevelElement(value: unknown): value is PlaitElement {
  return (
    isElement(value) &&
    typeof value.type === 'string' &&
    (value.type === 'group' || Boolean(value.points?.length))
  );
}

function hasUnsafeUrl(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(hasUnsafeUrl);
  if (!isRecord(value)) return false;
  return Object.entries(value).some(([key, entry]) =>
    typeof entry === 'string'
      ? // Browsers skip control characters and spaces when they read a scheme.
        URL_KEYS.includes(key) && EXECUTABLE_URL.test(entry.replace(/[\s\p{Cc}]/gu, ''))
      : hasUnsafeUrl(entry),
  );
}

function parseViewport(value: unknown): Viewport {
  const { zoom, origination } = isRecord(value) ? value : {};
  return {
    zoom: typeof zoom === 'number' && Number.isFinite(zoom) && zoom > 0 ? zoom : 1,
    ...(isPoint(origination) && { origination: origination as Viewport['origination'] }),
  };
}

export function parseBoardFile(contents: string): BoardFile {
  let data: unknown;
  try {
    data = JSON.parse(contents);
  } catch {
    throw new Error('This file is not valid JSON.');
  }

  if (!isRecord(data) || data.type !== 'thinkix' || !Array.isArray(data.elements)) {
    throw new Error('This is not a Thinkix board file.');
  }
  if (!data.elements.every(isTopLevelElement)) {
    throw new Error('This board file is damaged: some elements are not valid.');
  }
  if (hasUnsafeUrl(data.elements)) {
    throw new Error('This board file contains an unsafe link, so it was not opened.');
  }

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

export function sanitizeFileName(name: string): string {
  return name.replace(/[^\p{L}\p{M}\p{N}_\-\s]/gu, '').trim() || 'board';
}

export function serializeBoard(board: PlaitBoard): string {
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

function assertDrawable(board: PlaitBoard, elements: PlaitElement[]): void {
  try {
    elements.forEach((element) => board.drawElement({ element } as PlaitPluginElementContext));
  } catch {
    throw new Error('This board file contains an element Thinkix cannot draw.');
  }
}

export async function loadBoardFromFile(board: PlaitBoard): Promise<(BoardFile & { name: string }) | null> {
  try {
    const file = await fileOpen({
      description: 'Thinkix Board files',
      extensions: [`.${FILE_EXTENSION}`, '.json'],
      mimeTypes: [MIME_TYPE],
    });
    const boardFile = parseBoardFile(await file.text());
    assertDrawable(board, boardFile.elements);
    return { ...boardFile, name: file.name.replace(/\.[^.]+$/, '') };
  } catch (error) {
    if (isAbortError(error)) return null;
    throw error;
  }
}
