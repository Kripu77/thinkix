import { act } from '@testing-library/react';
import type { PlaitBoard, PlaitElement } from '@plait/core';
import { sortFrames } from '@thinkix/frames';
import { beforeEach, expect, it, vi } from 'vitest';
import { executeRun } from '@/features/agent/tools/run-tool';
import { withScribble } from '@/features/board/plugins/scribble';
import { withFrames } from '@/features/frames/plugin/with-frames';
import { renderBoard } from './render-board';

const stroke = (id: string, x: number, extra: Partial<PlaitElement> = {}): PlaitElement => ({
  id,
  type: 'scribble',
  shape: 'ink',
  points: [[x, 0], [x + 100, 0], [x + 100, 100]],
  ...extra,
});

const arrow = (id: string, from: string, to: string, points: [number, number][]): PlaitElement => ({
  id,
  type: 'arrow-line',
  shape: 'straight',
  opacity: 1,
  texts: [],
  points,
  source: { marker: 'none', boundId: from, connection: [1, 0.5] },
  target: { marker: 'arrow', boundId: to, connection: [0, 0.5] },
});

const ELEMENTS: PlaitElement[] = [
  { id: 'old', type: 'frame', name: 'Old', order: 'a0', points: [[2000, 0], [2400, 200]] },
  stroke('held', 2100, { frameId: 'old' }),
  stroke('a', 0),
  stroke('b', 300),
  stroke('c', 1000),
  { id: 'pair', type: 'group' },
  stroke('left', 1300, { groupId: 'pair' }),
  stroke('right', 1500, { groupId: 'pair' }),
  arrow('ab', 'a', 'b', [[100, 50], [300, 50]]),
  arrow('bc', 'b', 'c', [[400, 50], [1000, 50]]),
];

async function run(command: string) {
  const board = await renderBoard(ELEMENTS, [withScribble, withFrames]);
  let output;
  await act(async () => {
    output = await executeRun(command, { board, currentBoardId: 'board', currentBoardName: 'Board' });
  });
  return { board, output };
}

const listFrames = (board: PlaitBoard) =>
  sortFrames(board.children).map(({ id, name }) => [
    name,
    board.children.filter(({ frameId }) => frameId === id).map((item) => item.id),
  ]);

const OLD = ['Old', ['held']];

beforeEach(() => {
  // happy-dom has no storage and no layout.
  vi.stubGlobal('localStorage', { getItem: () => null });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 2000, 1500));
});

it.each([
  ['frame "Both" a b', [OLD, ['Both', ['a', 'b', 'ab']]]],
  ['frame "Pair" left', [OLD, ['Pair', ['left', 'right']]]],
  ['frame "One" c && frame "Two" b', [OLD, ['One', ['c']], ['Two', ['b']]]],
  ['frame "Whole diagram" a', [OLD, ['Whole diagram', ['a', 'b', 'c', 'ab', 'bc']]]],
])('%s', async (command, frames) => {
  const { board, output } = await run(command);
  expect(output).toMatchObject({ exitCode: 0 });
  expect(listFrames(board)).toEqual(frames);
  expect(board.history.undos).toHaveLength(frames.length - 1);

  while (board.history.undos.length > 0) await act(async () => board.undo());
  expect(board.children).toEqual(ELEMENTS);
});

it.each([
  ['frame "New"', 'say which elements go in the frame'],
  ['frame " " a', 'the frame needs a name'],
  ['frame "New" a gone', 'gone: No such element'],
  ['frame "New" a held', 'held: already in the frame “Old”'],
  ['frame "New" old', 'a frame cannot go in a frame'],
])('%s is refused and changes nothing', async (command, reason) => {
  const { board, output } = await run(command);
  expect(output).toMatchObject({ exitCode: 1, text: expect.stringContaining(reason) });
  expect(board.children).toEqual(ELEMENTS);
});
