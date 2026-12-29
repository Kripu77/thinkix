import { act, render } from '@testing-library/react';
import { Board, Wrapper } from '@plait-board/react-board';
import { withGroup, withText } from '@plait/common';
import type { PlaitBoard, PlaitElement, PlaitPlugin } from '@plait/core';
import { withDraw } from '@plait/draw';
import { withMind } from '@plait/mind';

/** Mounts a real Plait board. `plugins` run after Plait's own, as in BoardCanvas. */
export async function renderBoard(elements: PlaitElement[] = [], plugins: PlaitPlugin[] = []): Promise<PlaitBoard> {
  let board: PlaitBoard | undefined;
  await act(async () => {
    render(
      <Wrapper options={{}} plugins={[withDraw, withText, withGroup, withMind, ...plugins]} value={elements}>
        <Board afterInit={(created) => (board = created)} />
      </Wrapper>,
    );
  });
  if (!board) throw new Error('The board did not mount');
  return board;
}
