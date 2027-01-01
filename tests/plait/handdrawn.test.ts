import { ArrowLineMarkerType, ArrowLineShape, createArrowLineElement } from '@plait/draw';
import { expect, it } from 'vitest';
import { markHanddrawn, withHanddrawn } from '@/features/board/plugins/handdrawn-mode';
import { renderBoard } from './render-board';

it('gives an arrow a long open head in hand-drawn style only', async () => {
  const ends = [{ marker: ArrowLineMarkerType.none }, { marker: ArrowLineMarkerType.openTriangle }] as const;
  const arrow = createArrowLineElement(ArrowLineShape.straight, [[0, 0], [200, 0]], ...ends, [], { strokeWidth: 2 });
  const findHeadStart = async (isOn: boolean) => {
    await renderBoard([arrow], [withHanddrawn, (board) => (markHanddrawn(board, isOn), board)]);
    return Number([...document.querySelectorAll('mask + g path')].at(-1)!.getAttribute('d')!.match(/[\d.]+/)![0]);
  };
  expect(await findHeadStart(false)).toBeGreaterThan(185);
  expect(await findHeadStart(true)).toBeLessThan(180);
});
