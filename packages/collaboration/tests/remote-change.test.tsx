import { useEffect } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import * as Y from 'yjs';
import { BoardTransforms, PlaitBoard, Transforms, cacheSelectedElements, isDragging, type PlaitElement, type PlaitPlugin, type Point } from '@plait/core';
import { BoardCreationMode, setCreationMode } from '@plait/common';
import { ArrowLineMarkerType, ArrowLineShape, BasicShapes, createArrowLineElement, createGeometryElement } from '@plait/draw';
import { TooltipProvider } from '@thinkix/ui';
import { SyncBusProvider, useSyncBus, type BoardElement } from '@thinkix/collaboration';
import { BoardCanvas } from '@/features/board/components/BoardCanvas';
import { BoardProvider, useBoardState } from '@/features/board/hooks/use-board-state';
import { BoardDoc } from '../src/board-doc';

const NO_PLUGINS: PlaitPlugin[] = [];

vi.unmock('@plait/core');
vi.unmock('@plait-board/react-board');
vi.unmock('laser-pen');
vi.unmock('roughjs');
vi.unmock('is-hotkey');

let board: PlaitBoard;
let mine: BoardDoc;
let peer: BoardDoc;
let errors: string[];

function Room() {
  const { board: mounted } = useBoardState();
  const { syncBus } = useSyncBus();
  useEffect(() => {
    if (!mounted) return;
    board = mounted;
    const showDoc = () => {
      syncBus.emitRemoteChange(mine.read());
      mine.markShown(mounted.children as BoardElement[]);
    };
    showDoc();
    const stopRemote = mine.onRemoteChange(showDoc);
    const stopLocal = syncBus.subscribeToLocalChanges((elements) => mine.write(elements));
    return () => {
      stopRemote();
      stopLocal();
    };
  }, [mounted, syncBus]);
  return null;
}

function relay(from: BoardDoc, to: BoardDoc) {
  from.ydoc.on('update', (update, origin) => {
    if (origin !== 'network') Y.applyUpdate(to.ydoc, update, 'network');
  });
}

const nextFrame = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 40)));

async function openRoom(elements: PlaitElement[]) {
  mine = new BoardDoc();
  peer = new BoardDoc();
  relay(mine, peer);
  relay(peer, mine);
  peer.write(elements as BoardElement[]);
  render(
    <TooltipProvider>
      <BoardProvider>
        <SyncBusProvider>
          <BoardCanvas isInTalk={false} plugins={NO_PLUGINS} />
          <Room />
        </SyncBusProvider>
      </BoardProvider>
    </TooltipProvider>,
  );
  await nextFrame();
}

async function peerWrites(change: (elements: BoardElement[]) => BoardElement[]) {
  const shown = peer.read();
  peer.markShown(shown);
  await act(async () => peer.write(change(shown)));
}

const peerDeletes = (id: string) => peerWrites((elements) => elements.filter((element) => element.id !== id));

function pointerEvent(type: string, [clientX, clientY]: Point) {
  const event = new PointerEvent(type, { clientX, clientY, button: 0, pointerId: 1 });
  Object.defineProperties(event, { x: { value: clientX }, y: { value: clientY }, target: { value: PlaitBoard.getHost(board) } });
  return event;
}

async function press(point: Point) {
  act(() => board.pointerDown(pointerEvent('pointerdown', point)));
  await nextFrame();
}

async function moveTo(point: Point) {
  act(() => board.pointerMove(pointerEvent('pointermove', point)));
  await nextFrame();
}

async function release(point: Point) {
  await act(async () => {
    board.pointerUp(pointerEvent('pointerup', point));
    board.globalPointerUp(pointerEvent('pointerup', point));
  });
  await nextFrame();
}

async function select(ids: string[]) {
  await act(async () => Transforms.setSelection(board, { anchor: [0, 0], focus: [0, 0] }));
  cacheSelectedElements(board, board.children.filter(({ id }) => ids.includes(id)));
}

const shape = (id: string, x: number): PlaitElement => ({
  ...createGeometryElement(BasicShapes.rectangle, [[x, 0], [x + 100, 100]], id),
  id,
});
const shapes = () => [shape('a', 0), shape('b', 200), shape('c', 400)];
const getTopics = (element?: BoardElement) => (element?.children ?? []) as BoardElement[];
const inRoom = (id: string) => peer.read().find((element) => element.id === id);

const recordError = (event: ErrorEvent) => {
  event.preventDefault();
  errors.push(event.message);
};
const recordException = (error: Error) => void errors.push(error.message);

beforeEach(() => {
  errors = [];
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
  const viewBox = { baseVal: { x: 0, y: 0, width: 1000, height: 1000 } };
  Object.defineProperty(SVGSVGElement.prototype, 'viewBox', { configurable: true, get: () => viewBox });
  window.addEventListener('error', recordError);
  process.on('uncaughtException', recordException);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.removeEventListener('error', recordError);
  process.off('uncaughtException', recordException);
});

const gestures: { name: string; selected: string[]; from: Point; to: Point; result: object }[] = [
  { name: 'moving', selected: [], from: [250, 50], to: [280, 80], result: { points: [[230, 30], [330, 130]] } },
  { name: 'resizing', selected: ['b'], from: [300, 100], to: [330, 130], result: { points: [[200, 0], [330, 130]] } },
  { name: 'rotating', selected: ['b'], from: [187, 113], to: [210, 20], result: { angle: expect.closeTo(1.43, 2) } },
];

it.each(gestures)('keeps $name the same shape after someone deletes one before it', async ({ selected, from, to, result }) => {
  await openRoom(shapes());
  const untouched = inRoom('c');
  await select(selected);
  await press(from);
  await moveTo([from[0] + 15, from[1] - 15]);
  await peerDeletes('a');
  await moveTo(to);
  await release(to);

  expect(inRoom('b')).toMatchObject(result);
  expect(inRoom('c')).toEqual(untouched);
});

it.each(gestures)('stops $name a shape that someone deletes', async ({ selected, from, to }) => {
  await openRoom(shapes());
  await select(selected);
  await press(from);
  await moveTo([from[0] + 15, from[1] - 15]);
  await peerDeletes('b');
  await moveTo(to);
  await release(to);

  expect(peer.read().map(({ id }) => id)).toEqual(['a', 'c']);
  expect(inRoom('c')?.points).toEqual([[400, 0], [500, 100]]);
  expect(isDragging(board)).toBe(false);
  expect(errors).toEqual([]);
});

it('resizes what is left of a selection when someone deletes part of it', async () => {
  await openRoom(shapes());
  await select(['b', 'c']);
  await press([500, 100]);
  await moveTo([520, 120]);
  await peerDeletes('b');
  await moveTo([530, 130]);
  await release([530, 130]);

  expect(peer.read().map(({ id }) => id)).toEqual(['a', 'c']);
  expect(inRoom('c')?.points).toEqual([[420, 0], [530, 130]]);
  expect(errors).toEqual([]);
});

it('frees an arrow from a shape that someone deletes while its other end is dragged', async () => {
  const arrow = createArrowLineElement(
    ArrowLineShape.straight, [[300, 50], [380, 250]], { boundId: 'b', connection: [1, 0.5], marker: ArrowLineMarkerType.none }, { marker: ArrowLineMarkerType.arrow }, [],
  );
  await openRoom([...shapes(), { ...arrow, id: 'arrow' }]);
  await select(['arrow']);
  await press([380, 250]);
  await moveTo([400, 270]);
  await peerDeletes('b');
  await moveTo([420, 290]);
  await release([420, 290]);

  expect(inRoom('arrow')).toMatchObject({ points: [[300, 50], [420, 290]], source: { marker: 'none' } });
  expect(inRoom('arrow')?.source).not.toHaveProperty('boundId');
  expect(errors).toEqual([]);
});

it('goes on drawing an arrow from a shape that someone deletes', async () => {
  await openRoom(shapes());
  BoardTransforms.updatePointerType(board, ArrowLineShape.straight);
  setCreationMode(board, BoardCreationMode.drawing);
  await press([300, 50]);
  await moveTo([350, 50]);
  await peerDeletes('b');
  await moveTo([380, 250]);
  await release([380, 250]);

  expect(peer.read().at(-1)).toMatchObject({ type: 'arrow-line', points: [[300, 50], [380, 250]] });
});

async function dragTopicOntoAnother() {
  const topic = (id: string) => ({ id, type: 'mind_child', data: { topic: { children: [{ text: id }] } }, children: [] });
  const children = ['first', 'target', 'other', 'dragged'].map(topic);
  await openRoom([{ ...topic('mind'), type: 'mindmap', isRoot: true, layout: 'right', points: [[100, 500]], rightNodeCount: 4, children }]);
  const [, target, , dragged] = board.children[0].children!.map((child) => board.getRectangle(child)!);
  const drop: Point = [target.x + target.width - 2, target.y + target.height / 2];
  await press([dragged.x + dragged.width / 2, dragged.y + dragged.height / 2]);
  await moveTo(drop);
  return drop;
}

it('drops a mind map node on its target after someone deletes the topic above', async () => {
  const drop = await dragTopicOntoAnother();
  await peerWrites(([mind]) => [{ ...mind, rightNodeCount: 3, children: getTopics(mind).slice(1) }]);
  await release(drop);

  const outline = getTopics(inRoom('mind')).map((child) => [child.id, getTopics(child).map(({ id }) => id)]);
  expect(outline).toEqual([['target', ['dragged']], ['other', []]]);
});

it('lets go of a mind map node when someone deletes the whole map', async () => {
  const drop = await dragTopicOntoAnother();
  await peerDeletes('mind');
  await moveTo(drop);
  await release(drop);

  expect(peer.read()).toEqual([]);
});
