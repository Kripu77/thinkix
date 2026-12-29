import { act } from '@testing-library/react';
import { PlaitHistoryBoard, Transforms, type PlaitElement } from '@plait/core';
import type { BoardElement } from '@thinkix/collaboration';
import { expect, it } from 'vitest';
import * as Y from 'yjs';
import { withScribble } from '@/features/board/plugins/scribble';
import { BoardDoc } from '../../packages/collaboration/src/board-doc';
import { renderBoard } from './render-board';

/** Longer than Yjs waits by default before it starts a new step. */
const PAUSE_MS = 550;
const stroke = (id: string, x = 0): PlaitElement => ({ id, type: 'scribble', shape: 'ink', points: [[x, 0], [x + 50, 0], [x + 50, 50]] });

async function openRoom() {
  const board = await renderBoard([], [withScribble]);
  const doc = new BoardDoc();
  const ids = () => doc.read().map(({ id }) => id);
  doc.takeOverHistory(board);
  const change = (run: () => void) =>
    act(async () => {
      run();
      doc.write(board.children as BoardElement[]);
    });
  const add = (id: string) => Transforms.insertNode(board, stroke(id), [board.children.length]);
  return { board, doc, ids, change, add };
}

it('undoes one action at a time in a room, however fast or slow each was', async () => {
  const { board, ids, change, add } = await openRoom();
  await change(() => add('first'));
  await change(() => add('second'));
  await change(() => PlaitHistoryBoard.withNewBatch(board, () => add('drawing')));
  await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
  await change(() => PlaitHistoryBoard.withMerging(board, () => add('drawing-end')));
  expect(ids()).toEqual(['first', 'second', 'drawing', 'drawing-end']);

  board.undo();
  expect(ids()).toEqual(['first', 'second']);
  board.undo();
  expect(ids()).toEqual(['first']);
  board.redo();
  expect(ids()).toEqual(['first', 'second']);
});

it('leaves what someone else did to my shape since', async () => {
  const { board, doc, change, add } = await openRoom();
  await change(() => add('shape'));
  await change(() => Transforms.setNode(board, { points: stroke('', 10).points }, [0]));

  const other = new BoardDoc();
  Y.applyUpdate(other.ydoc, Y.encodeStateAsUpdate(doc.ydoc));
  other.markShown(other.read());
  other.write([{ ...other.read()[0], points: stroke('', 99).points }]);
  Y.applyUpdate(doc.ydoc, Y.encodeStateAsUpdate(other.ydoc));

  board.undo();
  expect(doc.read()).toEqual([expect.objectContaining({ id: 'shape', points: stroke('', 99).points })]);
});
