import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ELK, { type ElkNode } from 'elkjs/lib/elk.bundled.js';
import { createBoard, withHistory, type PlaitBoard, type PlaitElement } from '@plait/core';
import { BoardDrawing } from '@/features/agent/drawing/board-drawing';
import { DrawingParser, MAX_LINES, type GraphBlock } from 'thinkix-dsl';
import { layoutDrawing } from '@thinkix/board-tools/drawing/layout';
import { runElk } from '@/features/agent/drawing/elk';
import { findFaults } from '../__utils__/diagram-faults';
import { DECISIONS, RIDE_SHARING } from '../__utils__/drawings';
import { hasUnsafeUrl } from '@thinkix/shared';
import { getFrameRect, getLink, getText, getWords, isFrame, sortFrames } from '@thinkix/plait-utils';
import { getElementText } from '@thinkix/board-tools/serializer';

vi.mock('@/features/agent/drawing/elk', () => {
  const elk = new ELK();
  const layouts = new Map<string, Promise<ElkNode>>();
  return {
    runElk: async (graph: ElkNode) => {
      const key = JSON.stringify(graph);
      if (!layouts.has(key)) layouts.set(key, elk.layout(graph));
      return structuredClone(await layouts.get(key));
    },
  };
});

const EVERYTHING = `# Checkout
flow right
  web: Web app {pill blue}
  web -> later
  group later: Later
    task: Task
  group core: Core services
    orders: Orders API | Go {green}
    db: Orders {database}
      - id: uuid
      - total: money
  web -> orders: Checks out
  orders --> db
  orders <-> Billing: "Charges: card"
sequence
  user: Customer
  user -> api: Sign in
  api -> api: Check
mind Launch
  - Marketing
    - Press kit
  - Product
notes
  - Ship in March {yellow}
`;

const SLIDES = `frame Goals
  flow
    grow: Grow sales | Double the orders by June, in every country we sell to today {rocket}
    care: Care
    team: Build the team
frame Plan
# Plan
flow right
  a: Start with a long name that wraps
  a -> b
  b -> c
  c -> d
  d -> e
  e -> f
frame Ideas
mind Launch
  - Marketing
    - Press kit
frame Later
flow
`;

function parse(text: string) {
  const parser = new DrawingParser();
  parser.read(text, true);
  return parser.blocks;
}

const parseFlow = (lines: string) => parse(`flow\n${lines}`)[0] as GraphBlock;

const describeBoard = (elements: PlaitElement[]): unknown[] =>
  elements.map((element) => [
    element.type,
    element.shape,
    getElementText(element),
    element.points,
    describeBoard(element.children ?? []),
  ]);

describe('the board language', () => {
  it('reads nodes, groups, fields and arrows', () => {
    const [, flow] = parse(EVERYTHING) as [unknown, GraphBlock];
    const nodes = Object.fromEntries(flow.nodes);
    expect(nodes.web).toMatchObject({ label: 'Web app', shape: 'pill', color: 'blue', parentId: undefined });
    expect(nodes.db).toMatchObject({ shape: 'database', parentId: 'core', fields: ['id: uuid', 'total: money'] });
    expect(nodes.Billing).toMatchObject({ label: 'Billing', isDeclared: false });
    expect(flow.edges.map(({ from, to, label }) => [from, to, label])).toEqual([
      ['web', 'later', ''],
      ['web', 'orders', 'Checks out'],
      ['orders', 'db', ''],
      ['orders', 'Billing', 'Charges: card'],
    ]);
    expect(flow.edges[2]).toMatchObject({ isDashed: true, hasEndArrow: true, hasStartArrow: false });
    expect(flow.edges[3]).toMatchObject({ isDashed: false, hasStartArrow: true });
  });

  it.each([
    ['api: Path /users/{id}', 'api', 'Path /users/{id}'],
    ['a: Sends a -> b', 'a', 'Sends a -> b'],
    ['a: Two\\nlines', 'a', 'Two\nlines'],
    ['Just a name', 'Just a name', 'Just a name'],
    ['a:', 'a', 'a'],
    ['a: Done {pill mauve}', 'a', 'Done'],
    ['a: GET /users/{user}', 'a', 'GET /users/{user}'],
    ['a: GET /{user}/cards {nobody}', 'a', 'GET /{user}/cards {nobody}'],
  ])('keeps the text of %s', (line, id, label) => {
    expect([...parseFlow(line).nodes.values()]).toMatchObject([{ id, label }]);
    expect(parseFlow(line).edges).toEqual([]);
  });

  it.each([
    'a: Title {orange database user} | small text',
    'a: {database} Title {user} | small text {orange}',
    'a: Title | small {orange, user} text {database}',
    'a: Title{orange} | small text {database user @https://a.com/x}',
    'a {orange}: Title {database} | small text {user}',
  ])('reads the marks of %s', (line) => {
    const parser = new DrawingParser();
    const text = `flow\n${line}\n`;
    for (const end of [...text].keys()) parser.read(text.slice(0, end + 1));
    const [{ nodes }] = parser.blocks as [GraphBlock];
    expect([...nodes.values()]).toMatchObject([
      { id: 'a', label: 'Title', detail: 'small text', color: 'orange', shape: 'database', icon: 'user' },
    ]);
  });

  it('prints no marks from arrows, fields, topics and notes', () => {
    const [flow, mind, notes] = parse(
      'flow\n  a {orange} -> b: Yes {green} please\n  a: A\n    - id {key} uuid\nmind Plan {chart} now\nnotes\n  - Ship {yellow} soon',
    );
    expect(flow).toMatchObject({ edges: [{ from: 'a', to: 'b', label: 'Yes please' }] });
    expect((flow as GraphBlock).nodes.get('a')).toMatchObject({ label: 'A', color: 'orange', fields: ['id uuid'] });
    expect(mind).toMatchObject({ topics: [{ text: 'Plan now' }] });
    expect(notes).toMatchObject({ notes: [{ text: 'Ship soon', color: 'yellow' }] });
  });

  it('splits a chain of arrows, and ignores code fences', () => {
    const { edges } = parseFlow('```\na -> b -> c: then\n```');
    expect(edges.map(({ from, to, label }) => `${from}${to}${label}`)).toEqual(['abthen', 'bcthen']);
  });

  it('takes a box called frame for a box', () => {
    const { nodes, edges } = parseFlow('frame -> buffer: writes\nframe: Frame of the window {@o/r/a b.md}');
    expect([...nodes.values()].map(({ label, source }) => [label, source])).toEqual([
      ['Frame of the window', 'o/r/a b.md'],
      ['buffer', undefined],
    ]);
    expect(edges).toHaveLength(1);
  });

  it('reads a source written in the same braces as the style', () => {
    const [node] = parseFlow('a: Orders | By day {chart blue @https://a.com/x}').nodes.values();
    expect(node).toMatchObject({ label: 'Orders', detail: 'By day', color: 'blue', icon: 'chart', source: 'https://a.com/x' });
  });

  it('never lets groups contain each other', () => {
    const { nodes } = parseFlow('group a: A\n  group b: B\n    group a: Again\n    x: X');
    expect(nodes.get('a')?.parentId).toBeUndefined();
    expect(nodes.get('b')?.parentId).toBe('a');
  });
});

describe('drawing on the board', () => {
  let board: PlaitBoard;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'performance'] });
    vi.stubGlobal('localStorage', { getItem: () => null });
    board = withHistory(createBoard([], {}));
  });
  afterEach(() => vi.useRealTimers());

  const settle = async <T,>(work: Promise<T>) => {
    let isDone = false;
    void work.finally(() => {
      isDone = true;
    });
    while (!isDone) {
      await vi.advanceTimersByTimeAsync(200);
      await new Promise((resolve) => setImmediate(resolve));
    }
    return work;
  };
  const wait = (ms: number) => settle(new Promise((resolve) => setTimeout(resolve, ms)));
  const draw = (text: string, target = board) => settle(new BoardDrawing(target, crypto.randomUUID()).finish(text));

  const stream = async (text: string, chunkSize: number) => {
    const drawing = new BoardDrawing(board, 'call');
    for (let end = chunkSize; end < text.length; end += chunkSize) {
      drawing.read(text.slice(0, end));
      await wait(700);
    }
    return drawing;
  };

  it.each([1, 7, 40])('ends the same however the text arrives, in chunks of %i', async (chunkSize) => {
    const atOnce = withHistory(createBoard([], {}));
    await draw(EVERYTHING, atOnce);
    await settle((await stream(EVERYTHING, chunkSize)).finish(EVERYTHING));

    const byText = (a: unknown, b: unknown) => JSON.stringify(a).localeCompare(JSON.stringify(b));
    expect(describeBoard(board.children).sort(byText)).toEqual(describeBoard(atOnce.children).sort(byText));
    expect(new Set(board.children.map(({ id }) => id)).size).toBe(board.children.length);
  });

  it('marks what came from an app, and leaves out a source nobody read', async () => {
    const links = new Map([['KRI-6', { url: 'https://linear.app/issue/KRI-6', title: 'Fix the login' }]]);
    const text = `# Plan {@KRI-6}
flow
  a: Fix the login {bolt green} {@KRI-6}
  b: Made up {@KRI-99}
mind Issues
  - Fix the login {@KRI-6}
notes
  - Ship it {yellow} {@KRI-6}`;
    await settle(new BoardDrawing(board, 'call', async () => links).finish(text));

    const shown = board.children.flatMap((element) => [element, ...(element.children ?? [])] as PlaitElement[]);
    const linked = shown.filter((element) => getLink(element, board));
    expect(linked.map((element) => getWords(getText(element, board)!))).toEqual(['Plan', 'Fix the login', 'Fix the login', 'Ship it']);
    expect(shown.map(getElementText)).toContain('Made up');
    expect(board.children.filter(hasUnsafeUrl)).toEqual([]);
  });

  it('draws nothing that a shared board would hold back', async () => {
    await draw(EVERYTHING);
    expect(board.children.filter(hasUnsafeUrl)).toEqual([]);
  });

  it('draws finished lines before the rest arrives, and undoes as one step', async () => {
    const drawing = await stream('flow\n  a: First\n  a -> b: Then\n  c: Thi', 5);
    expect(board.children.map(getElementText)).toEqual(['First', 'b', 'Then']);

    const report = await settle(drawing.finish('flow\n  a: First\n  a -> b: Then\n  c: Third'));
    expect(board.children).toHaveLength(4);
    expect(new Set(report?.elementIds)).toEqual(new Set(board.children.map(({ id }) => id)));
    const [first, second, arrow] = board.children;
    expect([arrow.source.boundId, arrow.target.boundId]).toEqual([first.id, second.id]);
    board.undo();
    expect(board.children).toEqual([]);
  });

  it.each([DECISIONS, EVERYTHING, RIDE_SHARING, SLIDES])('ends the same when it is cut after any shape and read again', async (text) => {
    const describeOrder = () => board.children.map(({ id, type, shape }) => [id, type, shape]);
    await settle(new BoardDrawing(board, 'call').finish(text));
    const uncut = describeOrder();

    for (let count = 1; count < uncut.length; count += 1) {
      board = withHistory(createBoard([], {}));
      const cut = new BoardDrawing(board, 'call');
      const reading = cut.finish(text);
      while (board.children.length < count) await wait(10);
      cut.stop();
      await settle(reading);
      await settle(new BoardDrawing(board, 'call').finish(text));
      expect(describeOrder(), `cut after ${count}`).toEqual(uncut);
    }
  });

  it('keeps shapes with short, similar names apart', async () => {
    const text = 'flow\n  an: First\n  c0: Second\n';
    await settle((await stream(text, 5)).finish(text));
    expect(board.children.map(getElementText)).toEqual(['First', 'Second']);
    expect(board.children[0].id).not.toBe(board.children[1].id);
  });

  it('leaves alone what someone moved or deleted while it was drawing', async () => {
    const text = 'flow right\n  a: First\n  b: Second\n  a -> b\n';
    const drawing = await stream(`${text} `, 1);
    board.apply({ type: 'set_node', path: [0], properties: {}, newProperties: { points: [[900, 900], [990, 950]] } });
    board.apply({ type: 'remove_node', path: [1], node: board.children[1] });
    await settle(drawing.finish(`${text}  c: Third\n  c -> a\n  c -> b`));

    expect(board.children[0].points).toEqual([[900, 900], [990, 950]]);
    expect(board.children.map(getElementText)).not.toContain('Second');
  });

  it('stops where it is, without a report, when it is stopped part way', async () => {
    const drawing = new BoardDrawing(board, 'call');
    const report = drawing.finish(RIDE_SHARING);
    await wait(400);
    drawing.stop();
    expect(await settle(report)).toBeUndefined();
    const count = board.children.length;
    await wait(2000);
    expect(count).toBeGreaterThan(0);
    expect(board.children).toHaveLength(count);
  });

  it.each([
    ['services', 'right', RIDE_SHARING],
    ['services', 'down', RIDE_SHARING],
    ['decisions', 'right', DECISIONS],
    ['decisions', 'down', DECISIONS],
  ])('draws %s without a fault, going %s', async (_, direction, text) => {
    const placed = await settle(
      layoutDrawing(board, parse(text.replace(/^flow \w+/, `flow ${direction}`)), [0, 0], (key) => key, runElk),
    );
    board.children = placed.map(({ element }) => element);
    expect(board.children.filter(({ type }) => type === 'arrow-line').length).toBeGreaterThan(7);
    expect(findFaults(board)).toEqual([]);
  });

  it.each([
    ['boxes', (name: string) => `b${name}: ${name}`],
    ['groups', (name: string) => `group g${name}: Group\n  b${name}: ${name}`],
  ])('fills rows with %s that no arrow joins, in the order they were written', async (_, write) => {
    const names = [1, 2, 3, 4, 5, 6].map((number) => `${number} is a box with quite a long label`);
    const lines = names.map(write).join('\n');
    const placed = await settle(layoutDrawing(board, parse(`flow down\n${lines}`), [0, 0], (key) => key, runElk));
    board.children = placed.map(({ element }) => element);
    const boxes = placed.filter(({ isBackground }) => !isBackground).map(({ element }) => element);
    expect(boxes.map(getElementText)).toEqual(names);
    expect(Math.max(...boxes.map(({ points }) => points![1][0]))).toBeLessThan(1100);
    expect(findFaults(board)).toEqual([]);
  });

  it('makes every frame a slide of one size, with its own things evenly on it', async () => {
    await draw(SLIDES);
    const frames = sortFrames(board.children);
    const rects = frames.map(getFrameRect);
    const sizes = rects.map(({ width, height, y }) => [width, height, y]);
    expect(frames.map(({ name }) => name)).toEqual(['Goals', 'Plan', 'Ideas', 'Later']);
    expect(new Set(sizes.map(String)).size).toBe(1);
    expect(findFaults(board).filter((fault) => !fault.endsWith('too close to its edge'))).toEqual([]);
    expect(board.children.map(getElementText)).not.toContain('flow');
    expect(rects.slice(1).every(({ x }, index) => x >= rects[index].x + rects[index].width)).toBe(true);
    expect(sizes[0][0] / sizes[0][1]).toBeCloseTo(16 / 9, 1);

    for (const frame of frames) {
      const { x, y, width, height } = getFrameRect(frame);
      const inside = board.children.filter(({ frameId }) => frameId === frame.id);
      const corners = inside.flatMap(({ points = [] }) => points);
      expect(corners.every(([cx, cy]) => cx > x && cx < x + width && cy > y && cy < y + height)).toBe(true);
      expect(inside.filter((item) => getElementText(item) === frame.name)).toHaveLength(1);
    }
    const cards = board.children.filter(({ frameId, shape }) => frameId === frames[0].id && shape === 'roundRectangle');
    expect(new Set(cards.map(({ points: [[x1, y1], [x2, y2]] = [] }) => `${x2 - x1}x${y2 - y1}`)).size).toBe(1);
    expect(board.children.filter((item) => !isFrame(item) && !item.frameId)).toEqual([]);
  });

  it('survives groups that are empty, looping arrows and arrows to groups', async () => {
    const report = await draw('flow\ngroup e: Empty\ngroup g: Full\n  a: A\na -> a: again\na -> g\ng -> e');
    expect(report?.exitCode).toBe(0);
    expect(board.children.filter(({ type }) => type === 'arrow-line')).toHaveLength(3);
  });

  it('reports an empty drawing as a failure, and caps a runaway one', async () => {
    expect((await draw('flow\n'))?.exitCode).toBe(1);
    const notes = Array.from({ length: MAX_LINES + 50 }, (_, index) => `  - n${index}`).join('\n');
    const report = await draw(`notes\n${notes}`);
    expect(board.children).toHaveLength(MAX_LINES - 1);
    expect(report?.text).toContain(`first ${MAX_LINES} lines`);
  });
});
