import { act } from '@testing-library/react';
import type { PlaitBoard, PlaitElement } from '@plait/core';
import { expect, it, vi } from 'vitest';
import { boardCommands } from '@thinkix/board-tools/commands';
import { executeRun } from '@thinkix/board-tools/run-tool';
import { getElementText } from '@thinkix/board-tools/serializer';
import { createRootTopic, createTopic } from '@thinkix/plait-utils';
import { renderBoard } from './render-board';

HTMLCanvasElement.prototype.getContext = (() => ({ measureText: (text: string) => ({ width: text.length * 7 }) })) as never;

const withTextShown = (board: PlaitBoard) =>
  Object.assign(board, { renderText: () => ({ update: () => {}, destroy: () => {} }) });

type Tree = [name: string, ...children: Tree[]];

const topic = (id: string, children: PlaitElement[] = [], extra: Partial<PlaitElement> = {}): PlaitElement => ({
  ...createTopic(id),
  ...extra,
  id,
  children,
});

const createMap = (): PlaitElement[] => [
  {
    ...createRootTopic('launch'),
    id: 'launch',
    points: [[0, 0]],
    children: [
      topic('marketing', [topic('press'), topic('social')]),
      topic('product', [topic('beta', [topic('testers')], { offset: [40, 90] })], { fill: '#ffe3cc', isCollapsed: true }),
    ],
  },
  { id: 'box', type: 'geometry', shape: 'rectangle', points: [[900, 0], [1000, 100]], text: { children: [{ text: 'box' }] } },
];

const openMap = () => renderBoard(createMap(), [withTextShown]);

const readTree = (element: PlaitElement): Tree => [getElementText(element), ...(element.children ?? []).map(readTree)];
const readMap = ({ children: [map] }: PlaitBoard): Tree[] => readTree(map).slice(1) as Tree[];

const run = (board: PlaitBoard, command: string) =>
  act(() => executeRun(command, { board, currentBoardId: 'board', currentBoardName: 'Board', commands: boardCommands, runElk: vi.fn() }));

const MARKETING: Tree = ['marketing', ['press'], ['social']];
const PRODUCT: Tree = ['product', ['beta', ['testers']]];

it.each<[string, string, Tree[], string]>([
  ['adds a topic', 'touch topic marketing "Party - at 5"', [['marketing', ['press'], ['social'], ['Party - at 5']], PRODUCT], 'Added “Party - at 5”'],
  ['adds a branch to the centre', 'touch topic launch Budget', [MARKETING, PRODUCT, ['Budget']], 'Added “Budget”'],
  [
    'adds topics with others below them',
    String.raw`touch topic press "Party\n  Music\n    Band\n- Food"`,
    [['marketing', ['press', ['Party', ['Music', ['Band']]], ['Food']], ['social']], PRODUCT],
    'Added 2 topics',
  ],
  ['moves a topic with all below it', 'patch beta parent=press', [['marketing', ['press', ['beta', ['testers']]], ['social']], ['product']], 'Edited “beta”'],
  ['moves a topic up, with new words', 'patch testers parent=launch text=People', [MARKETING, ['product', ['beta']], ['People']], 'Edited “People”'],
  ['removes a topic', 'rm beta', [MARKETING, ['product']], 'Deleted “beta”'],
])('%s, and one undo takes it back', async (_, command, expected, summary) => {
  const board = await openMap();
  const original = structuredClone(board.children);

  expect(await run(board, command)).toMatchObject({ exitCode: 0, summary });
  expect(readMap(board)).toEqual(expected);

  await act(async () => board.undo());
  expect(board.children).toEqual(original);
});

it.each([
  ['rm marketing', 0],
  ['patch marketing parent=beta', 0],
  ['rm product', 1],
  ['patch press parent=product', 1],
])('keeps the other branches on their side after %s', async (command, rightNodeCount) => {
  const [map] = createMap();
  const board = await renderBoard([{ ...map, layout: 'standard', rightNodeCount: 1 }], [withTextShown]);
  await run(board, command);
  expect(board.children[0].rightNodeCount).toBe(rightNodeCount);
});

it('opens a closed branch, and gives a new topic the look of its branch', async () => {
  const board = await openMap();
  await run(board, 'patch beta fontSize=24');
  await run(board, 'touch topic product Pricing');
  const product = board.children[0].children![1];
  expect(product.isCollapsed).toBe(false);
  expect(product.children![1]).toMatchObject({ fill: '#ffe3cc', data: { topic: { children: [{ 'font-size': '24' }] } } });
});

it.each([
  ['patch beta parent=testers', 'cannot go under itself'],
  ['patch beta parent=beta', 'cannot go under itself'],
  ['patch beta parent=gone', 'No such element'],
  ['patch beta parent=box', 'not a topic'],
  ['patch launch parent=beta', 'not its centre'],
  ['patch box parent=beta', 'not its centre'],
  ['touch topic', 'which topic'],
  ['touch topic gone Party', 'No such element'],
  ['touch topic box Party', 'not a topic'],
  ['touch topic beta "  "', 'needs some text'],
  [`touch topic beta "${'x\\n'.repeat(400)}"`, 'at most 400'],
])('refuses %s and changes nothing', async (command, reason) => {
  const board = await openMap();
  const before = board.children;
  expect(await run(board, command)).toMatchObject({ exitCode: 1, text: expect.stringContaining(reason) });
  expect(board.children).toBe(before);
});
