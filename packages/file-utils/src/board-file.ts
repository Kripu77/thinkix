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

interface BoardFile {
  type: 'thinkix';
  version: number;
  source: 'web';
  elements: PlaitElement[];
  viewport: Viewport;
  theme?: PlaitTheme;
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

export async function loadBoardFromFile(board: PlaitBoard): Promise<(BoardFile & { name: string }) | null> {
  try {
    const file = await fileOpen({
      description: 'Thinkix Board files',
      extensions: [`.${FILE_EXTENSION}`, '.json'],
      mimeTypes: [MIME_TYPE],
    });
    const boardFile = parseBoardFile(await file.text());
    if (!boardFile.elements.every((element) => canDraw(board, element))) {
      throw new Error('This board file contains an element Thinkix cannot draw.');
    }
    return { ...boardFile, name: file.name.replace(/\.[^.]+$/, '') };
  } catch (error) {
    if (isAbortError(error)) return null;
    throw error;
  }
}
