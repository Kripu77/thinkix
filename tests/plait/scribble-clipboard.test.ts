import { act } from '@testing-library/react';
import { duplicateElements } from '@plait/core';
import { expect, it } from 'vitest';
import { withScribble } from '@/features/board/plugins/scribble';
import { renderBoard } from './render-board';

it('duplicates the freehand stroke it is given, not the selected one', async () => {
  const stroke = { id: 'a', type: 'scribble', shape: 'ink', points: [[0, 0], [50, 20], [100, 0]] as [number, number][] };
  const board = await renderBoard([stroke], [withScribble]);
  await act(async () => duplicateElements(board, board.children, [200, 100]));
  expect(board.children.map(({ points }) => points)).toEqual([stroke.points, [[200, 100], [250, 120], [300, 100]]]);
});
