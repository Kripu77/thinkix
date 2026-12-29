import { expect, it } from 'vitest';
import { createBoard, type PlaitElement } from '@plait/core';
import { getElementColors } from '@/features/toolbar/components/inline/utils';

const board = createBoard([]);
const rectangle = (fields = {}) =>
  ({
    type: 'geometry',
    shape: 'rectangle',
    text: { children: [{ text: 'Hi', 'font-size': 24 }] },
    ...fields,
  }) as unknown as PlaitElement;

it('keeps shared values, including defaults, when identical elements are selected', () => {
  const single = getElementColors(board, [rectangle()]);
  expect(single).toMatchObject({ strokeWidth: 2, textMarks: { fontSize: '24' } });
  expect(getElementColors(board, [rectangle(), rectangle()])).toEqual(single);
});

it('blanks only the values that differ', () => {
  const colors = getElementColors(board, [
    rectangle({ fill: '#ff0000', strokeColor: '#111111' }),
    rectangle({ fill: '#00ff00', strokeColor: '#111111' }),
  ]);
  expect(colors).toMatchObject({ fill: '', stroke: '#111111', strokeWidth: 2 });
});

it('has nothing to show without a selection', () => {
  expect(getElementColors(board, [])).toBeNull();
});
