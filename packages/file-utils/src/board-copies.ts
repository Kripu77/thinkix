import type { PlaitBoard } from '@plait/core';
import type { Zippable } from 'fflate';
import { FILE_EXTENSION, MIME_TYPE, sanitizeFileName, serializeBoard } from './board-file';
import { download } from './filesystem';

interface SavedBoard extends Pick<PlaitBoard, 'viewport' | 'theme'> {
  name: string;
  elements: PlaitBoard['children'];
}

const serializeSaved = ({ elements, viewport, theme }: SavedBoard) =>
  serializeBoard({ children: elements, viewport, theme });

async function zipFiles(files: Zippable): Promise<Uint8Array<ArrayBuffer>> {
  const { zip } = await import('fflate');
  return new Promise((resolve, reject) => {
    zip(files, (error, archive) => (error ? reject(error) : resolve(archive as Uint8Array<ArrayBuffer>)));
  });
}

function nameFiles(boards: SavedBoard[]): string[] {
  const taken = new Set<string>();
  return boards.map((board) => {
    const base = sanitizeFileName(board.name);
    let name = base;
    for (let number = 2; taken.has(name.toLowerCase()); number++) name = `${base} ${number}`;
    taken.add(name.toLowerCase());
    return `${name}.${FILE_EXTENSION}`;
  });
}

export async function downloadBoards(boards: SavedBoard[]): Promise<void> {
  const names = nameFiles(boards);
  if (boards.length === 1) {
    download(new Blob([serializeSaved(boards[0])], { type: MIME_TYPE }), names[0]);
    return;
  }
  const encoder = new TextEncoder();
  const files = Object.fromEntries(
    boards.map((board, index) => [names[index], encoder.encode(serializeSaved(board))]),
  );
  download(new Blob([await zipFiles(files)], { type: 'application/zip' }), 'thinkix-boards.zip');
}
