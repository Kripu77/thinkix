import { act } from '@testing-library/react';
import { Transforms, addSelectedElement, clearSelectedElement, type PlaitBoard, type PlaitElement } from '@plait/core';
import type { BoardElement } from '@thinkix/collaboration';
import { getLink, getText, getWords } from '@thinkix/plait-utils';
import { beforeEach, expect, it, vi } from 'vitest';
import { addLinkPaste } from '@/features/board/plugins/add-link-paste';
import { readPreview, type Preview } from '@/features/links/read-preview';
import { BoardDoc } from '../../packages/collaboration/src/board-doc';
import { renderBoard } from './render-board';

vi.mock('@/features/links/read-preview', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/links/read-preview')>()),
  readPreview: vi.fn(),
}));

HTMLCanvasElement.prototype.getContext = (() => ({ measureText: (text: string) => ({ width: text.length * 7 }) })) as never;

const withTextShown = (board: PlaitBoard) =>
  Object.assign(board, { renderText: () => ({ update: () => {}, destroy: () => {} }) });

const URL = 'https://example.com/plan';
const PAGE: Preview = { title: 'The plan', src: 'data:image/png;base64,AAAA' };

const box = (words: string): PlaitElement => ({
  id: 'box', type: 'geometry', shape: 'rectangle', angle: 0, opacity: 1, textHeight: 20, strokeWidth: 2,
  points: [[0, 0], [100, 50]], text: { children: [{ text: words }], align: 'center' },
});
const mind = (words: string): PlaitElement => ({
  id: 'mind', type: 'mindmap', layout: 'right', isRoot: true, points: [[0, 0]], data: { topic: { children: [{ text: words }] } }, children: [],
});

const waiting: ((page: Preview) => void)[] = [];
beforeEach(() => {
  vi.mocked(readPreview).mockImplementation(() => new Promise((resolve) => waiting.push(resolve)));
});

const read = (board: PlaitBoard, element: PlaitElement) => ({ words: getWords(getText(element, board)!), url: getLink(element, board)?.url });
const paste = (board: PlaitBoard, text = URL) => act(async () => board.insertFragment({ text }, [300, 300]));
const arrive = (page = PAGE) => act(async () => waiting.forEach((answer) => answer(page)));
const pick = (board: PlaitBoard, ...elements: PlaitElement[]) => {
  clearSelectedElement(board);
  elements.forEach((element) => addSelectedElement(board, element));
};

it.each([
  ['a node', mind, '', 'The plan'],
  ['a node with words', mind, 'Mine', 'Mine'],
  ['a shape', box, '', 'The plan'],
  ['a shape with words', box, 'Mine', 'Mine'],
])('gives %s the link, and undoes it in one step', async (_name, create, words, shown) => {
  const board = await renderBoard([create(words)], [withTextShown, addLinkPaste]);
  pick(board, board.children[0]);
  await paste(board);
  expect(read(board, board.children[0]).words).toBe(words || 'example.com');
  await arrive();
  expect(read(board, board.children[0])).toEqual({ words: shown, url: URL });

  await act(async () => board.undo());
  expect(read(board, board.children[0])).toEqual({ words, url: undefined });
});

it('undoes later work without the title of an earlier link', async () => {
  const board = await renderBoard([box('')], [withTextShown, addLinkPaste]);
  pick(board, board.children[0]);
  await paste(board);
  await act(async () => Transforms.insertNode(board, { ...box('B'), id: 'later' }, [1]));
  await arrive();
  await act(async () => board.undo());
  expect(board.children).toHaveLength(2);
  await act(async () => board.undo());
  expect(board.children.map((element) => read(board, element))).toEqual([{ words: 'example.com', url: URL }]);
});

it('leaves words that changed before the title came', async () => {
  const board = await renderBoard([box('')], [withTextShown, addLinkPaste]);
  pick(board, board.children[0]);
  await paste(board);
  const text = getText(board.children[0])!;
  await act(async () => Transforms.setNode(board, { text: { ...text, children: [text.children[0], { text: 'Mine' }] } }, [0]));
  await arrive();
  expect(read(board, board.children[0])).toEqual({ words: 'Mine', url: URL });
  expect(getLink(board.children[0])).toMatchObject(PAGE);
});

it('adds a second link beside the first, never over it', async () => {
  const board = await renderBoard([box('Mine'), mind('Root')], [withTextShown, addLinkPaste]);
  for (const index of [0, 1]) {
    pick(board, board.children[index]);
    await paste(board);
    await paste(board, 'https://example.org/');
    await arrive();
  }
  const [shape, root, label] = board.children;
  expect([shape, root].map((element) => read(board, element).url)).toEqual([URL, URL]);
  expect(read(board, label)).toEqual({ words: 'The plan', url: 'https://example.org/' });
  expect(label.points![0]).toEqual([0, 66]);
  expect(root.children!.map((child) => read(board, child))).toEqual([{ words: 'The plan', url: 'https://example.org/' }]);
});

it('leaves ordinary text, and a paste over several things, to the board', async () => {
  const board = await renderBoard([box('A'), { ...box('B'), id: 'other' }], [withTextShown, addLinkPaste]);
  await paste(board, 'readme.md');
  expect(read(board, board.children[2])).toEqual({ words: 'readme.md', url: undefined });
  pick(board, board.children[0], board.children[1]);
  await paste(board);
  expect(board.children.some((element) => getLink(element, board))).toBe(false);
});

it('undoes a link and its title in one step in a room, and shares both', async () => {
  const board = await renderBoard([box('')], [withTextShown, addLinkPaste]);
  const doc = new BoardDoc();
  doc.takeOverHistory(board);
  const share = () => doc.write(board.children as BoardElement[]);
  share();
  pick(board, board.children[0]);
  await paste(board);
  share();
  await arrive();
  share();
  expect(getLink(doc.read()[0] as PlaitElement)).toEqual({ url: URL, ...PAGE });
  board.undo();
  expect(getLink(doc.read()[0] as PlaitElement)).toBeUndefined();
});
