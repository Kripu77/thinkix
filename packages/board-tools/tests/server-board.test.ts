import { readFileSync } from 'node:fs';
import { RectangleClient, Transforms, type PlaitBoard, type PlaitElement, type Point } from '@plait/core';
import { getFrames, insertFrame, isFrame } from '@thinkix/plait-utils';
import { DrawingParser } from 'thinkix-dsl';
import { expect, it } from 'vitest';
import { findFaults } from '../../../tests/__utils__/diagram-faults';
import { DECISIONS, RIDE_SHARING } from '../../../tests/__utils__/drawings';
import { boardCommands } from '../src/commands';
import type { CommandSpec } from '../src/commands/command';
import { refuseWithReason } from '../src/commands/folders';
import { drawAtOnce } from '../src/drawing/draw';
import { layoutDrawing } from '../src/drawing/layout';
import { getSafeInsertPosition } from '../src/placement';
import { executeRun } from '../src/run-tool';
import { getElementText } from '../src/serializer';
import { createServerBoard } from '../src/server/board';
import { runElk } from '../src/server/elk';
import { measureText } from '../src/server/measure-text';

const templates = {
  list: async () =>
    ['project-kickoff', 'system-design-full'].map((file) => ({ path: `/templates/team/${file}`, file, name: file, about: '', keywords: '' })),
  load: async (file: string) => JSON.parse(readFileSync(`features/templates/boards/${file}.json`, 'utf8')).elements,
};

const run = (board: PlaitBoard, command: string) =>
  executeRun(command, { board, currentBoardId: 'b', currentBoardName: 'Plan', commands: boardCommands, runElk, templates });

async function draw(board: PlaitBoard, text: string, origin: Point = getSafeInsertPosition(board)): Promise<void> {
  const parser = new DrawingParser();
  parser.read(text, true);
  for (const { element } of await layoutDrawing(board, parser.blocks, origin, (key) => key, runElk)) {
    Transforms.insertNode(board, element, [board.children.length]);
  }
}

const framesComeFirst = ({ children }: PlaitBoard) => children.slice(0, children.filter(isFrame).length).every(isFrame);
const find = (board: PlaitBoard, id: string): PlaitElement => board.children.find((element) => element.id === id)!;

it('runs without a page', () => {
  expect([typeof document, typeof window]).toEqual(['undefined', 'undefined']);
});

it.each([
  ['services', RIDE_SHARING],
  ['services going down', RIDE_SHARING.replace('flow right', 'flow down')],
  ['decisions', DECISIONS],
])('draws %s without a fault', async (_, text) => {
  const board = createServerBoard([]);
  await draw(board, text);
  expect(board.children.length).toBeGreaterThan(15);
  expect(findFaults(board)).toEqual([]);
});

it('gives what lands in a frame that frame, and keeps frames first', async () => {
  const board = createServerBoard([]);
  await draw(board, 'flow\n  loose: Loose');
  insertFrame(board, { id: 'frame', name: 'Plan', points: [[1000, 0], [2000, 1000]] });
  await draw(board, 'flow\n  a: First\n  b: Second\n  a -> b', [1100, 100]);
  expect(find(board, '0/a').frameId).toBe('frame');
  expect(find(board, '0/edge/0').frameId).toBe('frame');
  expect(find(board, '0/loose').frameId).toBeUndefined();

  await run(board, 'patch 0/loose at=1500,500');
  expect(find(board, '0/loose').frameId).toBe('frame');
  await run(board, 'patch 0/loose at=0,0 && frame Other 0/loose');
  expect(getFrames(board)).toHaveLength(2);
  expect(framesComeFirst(board)).toBe(true);
});

it('copies a template, a mind map and a frame with ids of their own', async () => {
  const board = createServerBoard([]);
  await run(board, 'cp /templates/team/project-kickoff && cp /templates/team/system-design-full');
  expect(framesComeFirst(board)).toBe(true);
  const mind = board.children.find(({ type }) => type === 'mindmap')!;
  const [frame] = getFrames(board);
  await run(board, `cp ${mind.id} && cp ${frame.id}`);

  const collectIds = (elements: PlaitElement[]): string[] =>
    elements.flatMap(({ id, children = [] }) => [id, ...collectIds(children)]);
  const ids = collectIds(board.children);
  expect(new Set(ids).size).toBe(ids.length);
  const bound = board.children.flatMap(({ source, target }) => [source?.boundId, target?.boundId]).filter(Boolean);
  expect(bound.length).toBeGreaterThan(20);
  expect(ids).toEqual(expect.arrayContaining(bound));
  expect(getFrames(board).at(-1)!.name).toBe(`${frame.name} copy`);
});

it('knows how much room a mind map takes', async () => {
  const topics = Array.from({ length: 12 }, (_, index) => `  - Topic number ${index}`).join('\n');
  const board = createServerBoard([]);
  const parser = new DrawingParser();
  parser.read(`mind Launch\n${topics}`, true);
  const [root, ...others] = await layoutDrawing(board, parser.blocks, [0, 0], (key) => key, runElk);
  Transforms.insertNode(board, { ...root.element, children: others.map(({ element }) => element) }, [0]);
  const [x] = getSafeInsertPosition(board);
  const rects = board.children[0].children!.map((topic) => board.getRectangle(topic)!);
  expect(x).toBeGreaterThan(Math.max(...rects.map((rect) => rect.x + rect.width)));
  expect(rects.some((rect, index) => rects.slice(index + 1).some((other) => RectangleClient.isHit(rect, other)))).toBe(false);
});

it('sees the new size of a mind map after an edit', async () => {
  const board = createServerBoard([]);
  await run(board, 'cp /templates/team/project-kickoff');
  getSafeInsertPosition(board);
  await run(board, `patch ${board.children[0].id} text="A far longer title than the one that was here before"`);
  expect(getSafeInsertPosition(board)).toEqual(getSafeInsertPosition(createServerBoard(structuredClone(board.children))));
});

it('lays a mind map out again when a topic is added or moved', async () => {
  const board = createServerBoard([]);
  await drawAtOnce(board, 'mind Launch\n  - First\n  - Second\n  - Third', 'call', runElk);
  const [first, second, third] = board.children[0].children!;
  await run(board, `touch topic ${first.id} "Party\n  Music" && patch ${third.id} parent=${second.id}`);

  const [{ children: [party] = [] }, { children: [moved] = [] }] = board.children[0].children!;
  const [partyRect, movedRect] = [party, moved].map((topic) => board.getRectangle(topic)!);
  expect(getElementText(party.children![0])).toBe('Music');
  expect(moved.id).toBe(third.id);
  expect(partyRect.y + partyRect.height).toBeLessThan(movedRect.y);
  expect(movedRect.x).toBeGreaterThan(board.getRectangle(board.children[0].children![1])!.x);
});

it('measures a very long word without holding up the server', async () => {
  const board = createServerBoard([]);
  await run(board, 'touch text Hi');
  const started = performance.now();
  await run(board, `patch ${board.children[0].id} size=200x50 text=${'x'.repeat(12_000)}`);
  expect(performance.now() - started).toBeLessThan(3000);
  expect(measureText('Hello', '14px Geist')).toBeGreaterThan(20);
}, 60_000);

it('stops at a command that breaks partway, and says the board is not fit to save', async () => {
  const board = createServerBoard([]);
  const breaks: CommandSpec = {
    help: '',
    run: async () => {
      insertFrame(board, { id: `half-${board.children.length}`, name: 'Half', points: [[0, 0], [100, 100]] });
      throw new Error('broke');
    },
  };
  const commands = { ...boardCommands, breaks };
  const options = { board, currentBoardId: 'b', currentBoardName: 'Plan', commands, runElk };
  expect(await executeRun('breaks ; touch sticky After', options)).toMatchObject({ exitCode: 1, isHalfDone: true });
  expect(board.children.map(({ id }) => id)).toEqual(['half-0']);

  const breaksInFolder = { ...boardCommands, breaks: { ...breaks, run: () => refuseWithReason('folder', async () => breaks.run([], { ...options, boards: [] })) } };
  expect(await executeRun('breaks ; touch sticky After', { ...options, commands: breaksInFolder })).toMatchObject({ isHalfDone: true });

  const refused = await executeRun('cat nope ; ls templates/none ; touch sticky After', options);
  expect(refused.isHalfDone).toBeUndefined();
  expect(board.children).toHaveLength(3);
});

it('wraps a very long label, and does not take minutes over it', async () => {
  const board = createServerBoard([]);
  await draw(board, `flow\n  a: ${'word '.repeat(2000)}`);
  const { width, height } = RectangleClient.getRectangleByPoints(board.children[0].points as Point[]);
  expect(width).toBeLessThan(1000);
  expect(height).toBeGreaterThan(1000);
});
