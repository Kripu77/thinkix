import { beforeEach, describe, it, expect, vi } from 'vitest';
import { createBoard, PlaitBoard, type PlaitElement } from '@plait/core';
import {
  applyFontSize,
  applyTextColor,
  applyTextMark,
  getTextMarks,
} from '@thinkix/plait-utils';

const leaves = [{ text: 'Hello ', bold: true }, { text: 'World', color: '#0000ff' }];

const shape = { id: 'shape', type: 'geometry', text: { children: leaves, align: 'center' } };
const mind = {
  id: 'mind',
  type: 'mindmap',
  children: [],
  data: { topic: { children: leaves }, emojis: ['x'] },
};
const image = { id: 'image', type: 'image' };

const createTestBoard = () => createBoard([shape, mind, image] as unknown as PlaitElement[], {});
const leavesOf = (element: PlaitElement) => (element.data?.topic ?? element.text).children;

describe('text transforms', () => {
  beforeEach(() => {
    // findPath reads maps that only a mounted board fills.
    vi.spyOn(PlaitBoard, 'findPath').mockImplementation((board, element) => [
      board.children.findIndex(({ id }) => id === element.id),
    ]);
  });

  it.each<[string, (board: PlaitBoard) => void, unknown[]]>([
    [
      'removes a mark that is set',
      (board) => applyTextMark(board, 'bold', board.children),
      [{ text: 'Hello ' }, { text: 'World', color: '#0000ff' }],
    ],
    [
      'adds a mark to every run',
      (board) => applyTextMark(board, 'italic', board.children),
      leaves.map((leaf) => ({ ...leaf, italic: true })),
    ],
    [
      'sets the color',
      (board) => applyTextColor(board, '#ff0000', board.children),
      leaves.map((leaf) => ({ ...leaf, color: '#ff0000' })),
    ],
    [
      'clears the color',
      (board) => applyTextColor(board, null, board.children),
      [{ text: 'Hello ', bold: true }, { text: 'World' }],
    ],
    [
      'sets the font size',
      (board) => applyFontSize(board, '24', board.children),
      leaves.map((leaf) => ({ ...leaf, 'font-size': '24' })),
    ],
  ])('%s on shapes and mind topics', (_, apply, expected) => {
    const board = createTestBoard();
    apply(board);
    expect(leavesOf(board.children[0])).toEqual(expected);
    expect(leavesOf(board.children[1])).toEqual(expected);
    expect(board.children[0].text.align).toBe('center');
    expect(board.children[1].data.emojis).toEqual(['x']);
    expect(board.children[2]).toEqual(image);
  });
});

describe('getTextMarks', () => {
  it('merges the marks of every run', () => {
    const board = createTestBoard();
    const marks = { bold: true, color: '#0000ff', italic: undefined, fontSize: undefined };
    expect(getTextMarks(board.children[0])).toMatchObject(marks);
    expect(getTextMarks(board.children[1], board)).toMatchObject(marks);
  });

  it.each([undefined, null, { children: 'not-an-array' }, { children: [] }])(
    'returns no marks for text %j',
    (text) => {
      const marks = getTextMarks({ id: 'x', type: 'geometry', text } as unknown as PlaitElement);
      expect(Object.values(marks).every((mark) => mark === undefined)).toBe(true);
    },
  );
});
