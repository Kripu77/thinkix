import { act } from '@testing-library/react';
import type { PlaitElement } from '@plait/core';
import { insertCopies } from '@thinkix/board-tools/placement';
import { expect, it } from 'vitest';
import { withScribble } from '@/features/board/plugins/scribble';
import { renderBoard } from './render-board';

it('keeps a pen stroke behind the shape that covers it', async () => {
  const stroke = { id: 'a', type: 'scribble', shape: 'ink', points: [[0, 0], [50, 20]] } as PlaitElement;
  const box = { id: 'b', type: 'geometry', shape: 'rectangle', points: [[0, 0], [90, 90]] } as PlaitElement;
  const board = await renderBoard([], [withScribble]);
  await act(async () => void insertCopies(board, [stroke, box]));
  expect(board.children.map(({ type }) => type)).toEqual(['scribble', 'geometry']);
});

it('keeps nested groups that this board has never held', async () => {
  const box = (id: string, groupId: string) =>
    ({ id, groupId, type: 'geometry', shape: 'rectangle', points: [[0, 0], [90, 90]] }) as PlaitElement;
  const groups = [{ id: 'inner', type: 'group', groupId: 'outer' }, { id: 'outer', type: 'group' }] as PlaitElement[];
  const board = await renderBoard();
  await act(async () => void insertCopies(board, [box('a', 'inner'), box('b', 'outer'), ...groups]));
  const [a, b, inner, outer] = board.children;
  expect(board.children).toHaveLength(4);
  expect([a.groupId, inner.groupId, b.groupId]).toEqual([inner.id, outer.id, outer.id]);
});
