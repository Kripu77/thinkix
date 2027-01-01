import { act } from '@testing-library/react';
import { duplicateElements, type PlaitElement } from '@plait/core';
import { insertCopies } from '@thinkix/board-tools/placement';
import { expect, it } from 'vitest';
import { withScribble } from '@/features/board/plugins/scribble';
import { renderBoard } from './render-board';

it.each(['ab', 'ba'])('keeps pen strokes and shapes in order when copied: %s', async (order) => {
  const stroke = { id: 'a', type: 'scribble', shape: 'ink', points: [[0, 0], [50, 20]] } as PlaitElement;
  const box = { id: 'b', type: 'geometry', shape: 'rectangle', points: [[0, 0], [90, 90]] } as PlaitElement;
  const items = order === 'ab' ? [stroke, box] : [box, stroke];
  const types = items.map(({ type }) => type);
  const board = await renderBoard([], [withScribble]);
  await act(async () => void insertCopies(board, items));
  await act(async () => duplicateElements(board, board.children, [200, 100]));
  expect(board.children.map(({ type }) => type)).toEqual([...types, ...types]);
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
