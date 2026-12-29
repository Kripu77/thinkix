import type { PlaitElement } from '@plait/core';

const boards = new Map<string, Promise<PlaitElement[]>>();

async function fetchBoard(file: string): Promise<PlaitElement[]> {
  const response = await fetch(`/templates/${file}`);
  if (!response.ok) throw new Error(`The template ${file} did not load`);
  return response.json();
}

// Not import(): the bundler remembers a script that failed, so trying again would never work.
export function loadBoard(file: string): Promise<PlaitElement[]> {
  const board = boards.get(file) ?? fetchBoard(file);
  boards.set(file, board);
  board.catch(() => boards.delete(file));
  return board;
}
