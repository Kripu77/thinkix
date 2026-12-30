import type { PlaitElement } from '@plait/core';

export async function readBoardFile(file: string): Promise<PlaitElement[]> {
  const board = await import(`./boards/${file}.json`);
  return board.default.elements;
}
