import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBoard, withHistory, type PlaitBoard, type PlaitElement } from '@plait/core';
import { BoardDrawing } from '@/features/agent/drawing/board-drawing';
import { DrawingParser, MAX_LINES, type GraphBlock } from '@/features/agent/drawing/parse';
import { getElementText } from '@/features/agent/tools/serializer';

const EVERYTHING = `# Checkout
flow right
  web: Web app {pill blue}
  web -> later
  group later: Later
    task: Task
  group core: Core services
    orders: Orders API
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
  ])('keeps the text of %s', (line, id, label) => {
    expect([...parseFlow(line).nodes.values()]).toMatchObject([{ id, label }]);
    expect(parseFlow(line).edges).toEqual([]);
  });

  it('splits a chain of arrows, and ignores code fences', () => {
    const { edges } = parseFlow('```\na -> b -> c: then\n```');
    expect(edges.map(({ from, to, label }) => `${from}${to}${label}`)).toEqual(['abthen', 'bcthen']);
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
    vi.useFakeTimers();
    board = withHistory(createBoard([], {}));
  });
  afterEach(() => vi.useRealTimers());

  const stream = (text: string, chunkSize: number) => {
    const drawing = new BoardDrawing(board);
    for (let end = chunkSize; end < text.length; end += chunkSize) {
      drawing.read(text.slice(0, end));
      vi.runAllTimers();
    }
    return drawing;
  };

  it.each([1, 7, 40])('ends the same however the text arrives, in chunks of %i', (chunkSize) => {
    const atOnce = withHistory(createBoard([], {}));
    new BoardDrawing(atOnce).finish(EVERYTHING);
    stream(EVERYTHING, chunkSize).finish(EVERYTHING);

    const byText = (a: unknown, b: unknown) => JSON.stringify(a).localeCompare(JSON.stringify(b));
    expect(describeBoard(board.children).sort(byText)).toEqual(describeBoard(atOnce.children).sort(byText));
    expect(new Set(board.children.map(({ id }) => id)).size).toBe(board.children.length);
  });

  it('draws finished lines before the rest arrives, and undoes as one step', () => {
    const drawing = stream('flow\n  a: First\n  b: Sec', 5);
    expect(board.children.map(getElementText)).toEqual(['First']);

    drawing.finish('flow\n  a: First\n  b: Second\n  a -> b');
    expect(board.children).toHaveLength(3);
    const [first, second, arrow] = board.children;
    expect([arrow.source.boundId, arrow.target.boundId]).toEqual([first.id, second.id]);
    board.undo();
    expect(board.children).toEqual([]);
  });

  it('leaves alone what someone moved or deleted while it was drawing', () => {
    const text = 'flow right\n  a: First\n  b: Second\n';
    const drawing = stream(`${text} `, 1);
    board.apply({ type: 'set_node', path: [0], properties: {}, newProperties: { points: [[900, 900], [990, 950]] } });
    board.apply({ type: 'remove_node', path: [1], node: board.children[1] });
    drawing.finish(`${text}  c: Third\n  c -> a\n  c -> b`);

    expect(board.children[0].points).toEqual([[900, 900], [990, 950]]);
    expect(board.children.map(getElementText)).not.toContain('Second');
  });

  it('survives groups that are empty, looping arrows and arrows to groups', () => {
    const drawing = new BoardDrawing(board);
    const report = drawing.finish('flow\ngroup e: Empty\ngroup g: Full\n  a: A\na -> a: again\na -> g\ng -> e');
    expect(report.exitCode).toBe(0);
    expect(board.children.filter(({ type }) => type === 'arrow-line')).toHaveLength(3);
  });

  it('reports an empty drawing as a failure, and caps a runaway one', () => {
    expect(new BoardDrawing(board).finish('flow\n').exitCode).toBe(1);
    const notes = Array.from({ length: MAX_LINES + 50 }, (_, index) => `  - n${index}`).join('\n');
    const report = new BoardDrawing(board).finish(`notes\n${notes}`);
    expect(board.children).toHaveLength(MAX_LINES - 1);
    expect(report.text).toContain(`first ${MAX_LINES} lines`);
  });
});
