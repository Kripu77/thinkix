import { describe, expect, it, vi } from 'vitest';
import { createBoard, idCreator, withHistory, type PlaitBoard, type PlaitElement } from '@plait/core';
import { parseMermaidToBoard } from '@thinkix/mermaid-to-thinkix';
import { executeRun, type RunOptions } from '@/features/agent/tools/run-tool';
import { parseChain, parseCommand } from '@/features/agent/tools/chain-parser';
import type { RunToolOutput } from '@/features/agent/tools/result-types';
import {
  STICKY_COLORS,
  STICKY_SUBTYPE,
} from '@/shared/constants';

vi.mock('@thinkix/mermaid-to-thinkix', () => ({
  parseMermaidToBoard: vi.fn(),
}));

vi.mock('@/features/board/utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/board/utils')>()),
  focusAndRevealElements: vi.fn(),
}));

interface MockMindElement extends PlaitElement {
  type: 'mindmap';
  points?: [number, number][];
  children?: MockMindElement[];
  data?: {
    topic?: {
      children?: Array<{ text?: string }>;
    };
  };
}

function createTestBoard(elements: PlaitElement[] = []): PlaitBoard {
  const board = withHistory(createBoard(elements, {}));
  // Like Plait, pasting gives every element a new id.
  board.insertFragment = (fragment) => {
    fragment?.elements?.forEach((element) => {
      board.apply({
        type: 'insert_node',
        node: { ...element, id: idCreator() },
        path: [board.children.length],
      });
    });
  };
  return board;
}

function shape(id: string, text = id, extra: Partial<PlaitElement> = {}): PlaitElement {
  return {
    id,
    type: 'geometry',
    shape: 'rectangle',
    points: [[0, 0], [100, 100]],
    text: { children: [{ text }] },
    ...extra,
  } as PlaitElement;
}

function mindTopic(text: string) {
  return { topic: { children: [{ text }] } };
}

function run(command: string, board: PlaitBoard, options: Partial<RunOptions> = {}) {
  return executeRun(command, {
    board,
    currentBoardId: 'board-1',
    currentBoardName: 'My Board',
    ...options,
  });
}

const flushHistory = () => Promise.resolve();

function expectSuccess(output: RunToolOutput): void {
  expect(output.exitCode).toBe(0);
}

describe('run-tool mind map flow', () => {
  it('inserts mind maps with an anchor point when run from the agent command surface', async () => {
    const board = createTestBoard();


    const output = await executeRun(`write mindmap "# Root\\n- Branch"`, {
      board,
      currentBoardId: 'board-1',
      currentBoardName: 'My Board',
    });

    expectSuccess(output);
    expect(output.text).toContain('Created mind:');
    expect(board.children).toHaveLength(1);

    const insertedMind = board.children[0] as MockMindElement;

    expect(insertedMind.type).toBe('mindmap');
    expect(insertedMind.points).toEqual([[0, 0]]);
    expect(insertedMind.data?.topic?.children?.[0]?.text).toBe('Root');
    expect(insertedMind.children).toHaveLength(1);
    expect(insertedMind.children?.[0].data?.topic?.children?.[0]?.text).toBe(
      'Branch',
    );
  });

  it('reads mind maps through the same prefixed references shown in ls output', async () => {
    const board = createTestBoard([
        {
          id: 'mind-1',
          type: 'mindmap',
          data: { topic: { children: [{ text: 'Tech Trends 2026' }] } },
          children: [
            {
              id: 'mind-branch-1',
              type: 'mindmap',
              data: { topic: { children: [{ text: 'Agentic AI' }] } },
              children: [
                {
                  id: 'mind-leaf-1',
                  type: 'mindmap',
                  data: { topic: { children: [{ text: 'Autonomous workflows' }] } },
                  children: [],
                } as MockMindElement,
              ],
            } as MockMindElement,
          ],
        } as MockMindElement,
      ]);

    const output = await executeRun('cat mind:mind-1', {
      board,
      currentBoardId: 'board-1',
      currentBoardName: 'My Board',
    });

    expectSuccess(output);
    expect(output.text).toContain('mind:mind-1');
    expect(output.text).toContain('root: "Tech Trends 2026"');
    expect(output.text).toContain('- mind:mind-branch-1 "Agentic AI"');
    expect(output.text).toContain('- mind:mind-leaf-1 "Autonomous workflows"');
  });

  it('searches inside mind map topics and nested branches', async () => {
    const board = createTestBoard([
        {
          id: 'mind-1',
          type: 'mindmap',
          data: { topic: { children: [{ text: 'Tech Trends 2026' }] } },
          children: [
            {
              id: 'mind-branch-1',
              type: 'mindmap',
              data: { topic: { children: [{ text: 'Quantum Computing' }] } },
              children: [],
            } as MockMindElement,
          ],
        } as MockMindElement,
      ]);

    const output = await executeRun('grep "quantum"', {
      board,
      currentBoardId: 'board-1',
      currentBoardName: 'My Board',
    });

    expectSuccess(output);
    expect(output.text).toContain('Found 1 match');
    expect(output.text).toContain('mind:mind-branch-1 "Quantum Computing"');
  });

  it('styles an entire Mermaid class box when patch targets a class text element', async () => {
    const board = createTestBoard([
        {
          id: 'trip-box',
          type: 'geometry',
          shape: 'rectangle',
          groupId: 'class-group-trip',
          metadata: { classId: 'Trip' },
          fill: '#ECECFF',
          strokeColor: '#9370DB',
          text: { children: [{ text: '' }] },
        } as PlaitElement,
        {
          id: 'trip-divider',
          type: 'arrow-line',
          groupId: 'class-group-trip',
          strokeColor: '#9370DB',
        } as PlaitElement,
        {
          id: 'trip-title',
          type: 'geometry',
          shape: 'text',
          groupId: 'class-group-trip',
          text: { children: [{ text: 'Trip' }] },
        } as PlaitElement,
        {
          id: 'trip-field',
          type: 'geometry',
          shape: 'text',
          groupId: 'class-group-trip',
          text: { children: [{ text: '+uuid tripId' }] },
        } as PlaitElement,
      ]);


    const output = await executeRun(
      'patch text:trip-title fill=#FDE68A stroke=#F59E0B textColor=#1F2937',
      {
        board,
        currentBoardId: 'board-1',
        currentBoardName: 'My Board',
      },
    );

    expectSuccess(output);
    expect(output.text).toContain('Updated class:Trip via');

    const box = board.children[0] as PlaitElement & {
      fill?: string;
      strokeColor?: string;
    };
    const divider = board.children[1] as PlaitElement & {
      strokeColor?: string;
    };
    const title = board.children[2] as PlaitElement & {
      text?: { children?: Array<{ text?: string; color?: string }> };
    };
    const field = board.children[3] as PlaitElement & {
      text?: { children?: Array<{ text?: string; color?: string }> };
    };

    expect(box.fill).toBe('#FDE68A');
    expect(box.strokeColor).toBe('#F59E0B');
    expect(divider.strokeColor).toBe('#F59E0B');
    expect(title.text?.children?.[0]?.color).toBe('#1F2937');
    expect(field.text?.children?.[0]?.color).toBe('#1F2937');
  });

  it('creates agent stickies with the shared sticky primitive and color parsing', async () => {
    const board = createTestBoard();


    const output = await executeRun('touch sticky "Agent note" color:blue', {
      board,
      currentBoardId: 'board-1',
      currentBoardName: 'My Board',
    });

    expectSuccess(output);
    expect(board.children).toHaveLength(1);

    const sticky = board.children[0] as PlaitElement & {
      subtype?: string;
      fill?: string;
      strokeColor?: string;
      text?: { children?: Array<{ text?: string }> };
    };

    expect(sticky.subtype).toBe(STICKY_SUBTYPE);
    expect(sticky.fill).toBe(STICKY_COLORS.blue.fill);
    expect(sticky.strokeColor).toBe(STICKY_COLORS.blue.stroke);
    expect(sticky.text?.children?.[0]?.text).toBe('Agent note');
  });

  it('prefers placing generated diagrams to the right before wrapping below', async () => {
    vi.mocked(parseMermaidToBoard).mockResolvedValue({
      elements: [
        {
          id: 'generated-1',
          type: 'geometry',
          shape: 'rectangle',
          points: [
            [0, 0],
            [100, 100],
          ],
          text: { children: [{ text: 'Generated' }] },
        } as PlaitElement,
      ],
      warnings: [],
    });

    const board = createTestBoard([
        {
          id: 'existing-1',
          type: 'geometry',
          shape: 'rectangle',
          points: [
            [0, 0],
            [100, 100],
          ],
          text: { children: [{ text: 'Existing' }] },
        } as PlaitElement,
      ]);

    board.insertFragment = vi.fn((fragment: { elements: PlaitElement[] }) => {
      board.children.push(...fragment.elements);
    });

    const output = await executeRun(`write mermaid "flowchart TD\\nA-->B"`, {
      board,
      currentBoardId: 'board-1',
      currentBoardName: 'My Board',
    });

    expectSuccess(output);
    expect(board.children).toHaveLength(2);

    const insertedDiagram = board.children[1] as PlaitElement & {
      points: [[number, number], [number, number]];
    };

    expect(insertedDiagram.points[0]).toEqual([130, 0]);
    expect(insertedDiagram.points[1]).toEqual([230, 100]);
  });

  it('creates and switches to a new board with mkdir', async () => {
    const currentBoard = createTestBoard();
    const createdBoard = createTestBoard();
    const onBoardCreate = vi.fn(async (name: string) => ({
      board: createdBoard,
      id: 'board-hello',
      name,
      createdAt: 1,
      updatedAt: 1,
    }));

    const output = await executeRun('mkdir hello', {
      board: currentBoard,
      currentBoardId: 'board-1',
      currentBoardName: 'My Board',
      currentBoardCreatedAt: 1,
      currentBoardUpdatedAt: 1,
      onBoardCreate,
    });

    expectSuccess(output);
    expect(onBoardCreate).toHaveBeenCalledWith('hello');
    expect(output.text).toContain('Created board /hello/');
    expect(output.text).toContain('Switched to /hello/');
    expect(output.text).toContain('Board ID: board-hello');
  });

  it('renders board switches as a clean single-line response', async () => {
    const currentBoard = createTestBoard();
    const targetBoard = createTestBoard();
    const onBoardSwitch = vi.fn(async () => ({
      board: targetBoard,
      id: 'board-1',
      name: 'My Board',
      createdAt: 1,
      updatedAt: 1,
    }));

    const output = await executeRun('cd "/My Board"', {
      board: currentBoard,
      currentBoardId: 'board-hello',
      currentBoardName: 'hello',
      currentBoardCreatedAt: 1,
      currentBoardUpdatedAt: 1,
      boards: [
        { id: 'board-hello', name: 'hello', elementCount: 1 },
        { id: 'board-1', name: 'My Board', elementCount: 250 },
      ],
      onBoardSwitch,
    });

    expectSuccess(output);
    expect(output.text).toContain('Switched to /My Board/');
    expect(output.text).not.toContain('Board ID:');
  });

  it('returns structured board listings for ls /', async () => {
    const currentBoard = createTestBoard(Array.from({ length: 250 }, (_, index) => ({
        id: `shape-${index}`,
        type: 'geometry',
        shape: 'rectangle',
        points: [
          [0, 0],
          [100, 100],
        ],
        text: { children: [{ text: `Node ${index}` }] },
      }) as PlaitElement));

    const output = await executeRun('ls /', {
      board: currentBoard,
      currentBoardId: 'board-1',
      currentBoardName: 'My Board',
      boards: [
        { id: 'board-1', name: 'My Board', elementCount: 250 },
        { id: 'board-hello', name: 'hello', elementCount: 1 },
      ],
    });

    expect(output.kind).toBe('board-list');
    expect(output.summary).toBe('Found 2 boards');
    expect(output.data).toEqual({
      boards: [
        {
          id: 'board-1',
          name: 'My Board',
          path: '/My Board/',
          elementCount: 250,
          isCurrent: true,
        },
        {
          id: 'board-hello',
          name: 'hello',
          path: '/hello/',
          elementCount: 1,
          isCurrent: false,
        },
      ],
      currentBoardId: 'board-1',
    });
  });

  it.each(['cd', 'rmdir'])('rejects ambiguous board names for %s', async (name) => {
    const changeBoard = vi.fn();
    const output = await run(`${name} hello`, createTestBoard(), {
      boards: [
        { id: 'board-2', name: 'hello', elementCount: 1 },
        { id: 'board-3', name: 'hello', elementCount: 2 },
      ],
      onBoardSwitch: changeBoard,
      onBoardDelete: changeBoard,
    });

    expect(output.exitCode).toBe(1);
    expect(output.text).toContain(`[error] ${name}: hello: multiple boards match this name`);
    expect(output.text).toContain('board-2 -> /hello/');
    expect(output.text).toContain('board-3 -> /hello/');
    expect(changeBoard).not.toHaveBeenCalled();
  });

  it('removes a board with rmdir', async () => {
    const currentBoard = createTestBoard();
    const onBoardDelete = vi.fn(async () => ({
      deletedBoardId: 'board-hello',
      deletedBoardName: 'hello',
    }));

    const output = await executeRun('rmdir hello', {
      board: currentBoard,
      currentBoardId: 'board-1',
      currentBoardName: 'My Board',
      currentBoardCreatedAt: 1,
      currentBoardUpdatedAt: 1,
      boards: [
        { id: 'board-1', name: 'My Board', elementCount: 250 },
        { id: 'board-hello', name: 'hello', elementCount: 1 },
      ],
      onBoardDelete,
    });

    expectSuccess(output);
    expect(onBoardDelete).toHaveBeenCalledWith('board-hello');
    expect(output.text).toContain('Removed /hello/');
  });

  it('continues on the fallback board after deleting the active board', async () => {
    const activeBoard = createTestBoard();
    const fallbackBoard = createTestBoard();
    const onBoardDelete = vi.fn(async () => ({
      deletedBoardId: 'board-hello',
      deletedBoardName: 'hello',
      nextBoard: {
        board: fallbackBoard,
        id: 'board-1',
        name: 'My Board',
        createdAt: 1,
        updatedAt: 1,
      },
    }));

    const output = await executeRun('rmdir hello && pwd', {
      board: activeBoard,
      currentBoardId: 'board-hello',
      currentBoardName: 'hello',
      currentBoardCreatedAt: 1,
      currentBoardUpdatedAt: 1,
      boards: [
        { id: 'board-hello', name: 'hello', elementCount: 1 },
        { id: 'board-1', name: 'My Board', elementCount: 250 },
      ],
      onBoardDelete,
    });

    expectSuccess(output);
    expect(output.text).toContain('/My Board/');
  });

  it('writes to the board created earlier in the same command chain', async () => {
    const currentBoard = createTestBoard();
    const createdBoard = createTestBoard();
    const onBoardCreate = vi.fn(async (name: string) => ({
      board: createdBoard,
      id: 'board-hello',
      name,
      createdAt: 1,
      updatedAt: 1,
    }));
    const onBoardPersist = vi.fn(async () => undefined);


    const output = await executeRun(`mkdir hello && write mindmap "# HSC\\n- Prepare\\n- Revise"`, {
      board: currentBoard,
      currentBoardId: 'board-1',
      currentBoardName: 'My Board',
      currentBoardCreatedAt: 1,
      currentBoardUpdatedAt: 1,
      onBoardCreate,
      onBoardPersist,
    });

    expectSuccess(output);
    expect(currentBoard.children).toHaveLength(0);
    expect(createdBoard.children).toHaveLength(1);
    expect(onBoardPersist).toHaveBeenCalledTimes(1);
    expect(onBoardPersist).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'board-hello',
        name: 'hello',
        board: createdBoard,
      }),
    );

    const insertedMind = createdBoard.children[0] as MockMindElement;
    expect(insertedMind.type).toBe('mindmap');
    expect(insertedMind.data?.topic?.children?.[0]?.text).toBe('HSC');
  });
});

describe('command parsing', () => {
  it.each([
    ['patch a text="New Label"', ['a', 'text=New Label']],
    ["patch a text='New Label' bold=true", ['a', 'text=New Label', 'bold=true']],
    ['patch a text=""', ['a', 'text=']],
    ["touch sticky Don't forget", ['sticky', "Don't", 'forget']],
    ['grep "say \\"hi\\""', ['say "hi"']],
    ["write mindmap '# Root\\n- Branch'", ['mindmap', '# Root\n- Branch']],
    ['write mermaid "A[\\"x\\"] -->|yes| B; C"', ['mermaid', 'A["x"] -->|yes| B; C']],
  ])('splits %s into arguments', (command, args) => {
    expect(parseChain(command)).toHaveLength(1);
    expect(parseCommand(command).args).toEqual(args);
  });

  it('does not let an apostrophe swallow the rest of the chain', () => {
    expect(parseChain("touch sticky Don't && ls").map(({ command }) => command)).toEqual([
      "touch sticky Don't",
      'ls',
    ]);
  });
});

describe('command chains', () => {
  it.each([
    ['cat nope && rm a ; rm b', ['a']],
    ['pwd || rm a && rm b', ['a']],
    ['cat nope || rm a && rm b', []],
    ['nope ; rm a', ['b']],
  ])('%s leaves %j', async (command, remaining) => {
    const board = createTestBoard([shape('a'), shape('b')]);
    await run(command, board);
    expect(board.children.map(({ id }) => id)).toEqual(remaining);
  });

  it('reports a failure in the middle of a chain', async () => {
    const output = await run('rm nope ; rm a', createTestBoard([shape('a')]));
    expect(output.text).toContain('rm: nope: No such element');
    expect(output.text).toContain('Removed 1 element');
  });

  it.each([
    ['returns false', async () => false],
    ['throws', async () => { throw new Error('quota'); }],
  ])('fails the command when saving %s', async (_, onBoardPersist) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const output = await run('rm a', createTestBoard([shape('a')]), { onBoardPersist });
    expect(output.exitCode).toBe(1);
    expect(output.text).toContain('could not be saved');
  });

  it('switches to a board whose unquoted name contains a space', async () => {
    const onBoardSwitch = vi.fn(async () => null);
    await run('cd My Plan', createTestBoard(), {
      boards: [
        { id: 'plan', name: 'My Plan', elementCount: 0 },
        { id: 'my', name: 'My', elementCount: 0 },
      ],
      onBoardSwitch,
    });
    expect(onBoardSwitch).toHaveBeenCalledWith('plan');
  });
});

describe('element commands', () => {
  it('removes an element once when it is referenced twice', async () => {
    const board = createTestBoard([shape('a'), shape('b'), shape('c')]);
    const output = await run('rm a shape:a', board);
    expect(board.children.map(({ id }) => id)).toEqual(['b', 'c']);
    expect(output.text).toContain('Removed 1 element');
  });

  it('removes a branch together with its parent and a later sibling', async () => {
    const child = { id: 'child', type: 'mind_child', data: mindTopic('Child'), children: [] };
    const mind = { id: 'mind', type: 'mindmap', data: mindTopic('Root'), children: [child] };
    const board = createTestBoard([mind as PlaitElement, shape('a'), shape('b')]);
    await run('rm mind child b', board);
    expect(board.children.map(({ id }) => id)).toEqual(['a']);
  });

  it('restores the whole element when a patch is undone', async () => {
    const original = shape('a', 'Old', { fill: '#ffffff' });
    const board = createTestBoard([original]);
    await run('patch a text="New" fill=#000000 stroke=#111111', board);
    expect(board.children[0]).toMatchObject({ fill: '#000000', text: { children: [{ text: 'New' }] } });

    await flushHistory();
    board.undo();
    expect(board.children[0]).toEqual(original);
  });

  it('patches the topic of a mind map branch', async () => {
    const child = { id: 'child', type: 'mind_child', data: mindTopic('Old'), children: [] };
    const board = createTestBoard([
      { id: 'mind', type: 'mindmap', data: mindTopic('Root'), children: [child] } as PlaitElement,
    ]);
    const output = await run('patch mind:child text="New" bold=true', board);
    const patched = board.children[0].children?.[0];
    expect(patched?.data.topic.children).toEqual([{ text: 'New', bold: true }]);
    expect(patched).not.toHaveProperty('text');
    expect(output.text).toContain('mind:child "New"');
  });

  it('replaces every formatted run when patching text', async () => {
    const board = createTestBoard([
      shape('a', '', { text: { children: [{ text: 'Hello ', bold: true }, { text: 'World' }] } }),
    ]);
    await run('patch a text=Bye', board);
    expect(board.children[0].text.children).toEqual([{ text: 'Bye', bold: true }]);
  });

  it('fails without saving when no property could be patched', async () => {
    const onBoardPersist = vi.fn();
    const output = await run('patch a nope=1 bold', createTestBoard([shape('a')]), { onBoardPersist });
    expect(output.exitCode).toBe(1);
    expect(output.text).toContain('unknown property: nope');
    expect(onBoardPersist).not.toHaveBeenCalled();
  });

  it('reports the ids that exist on the board after writing a diagram', async () => {
    vi.mocked(parseMermaidToBoard).mockResolvedValue({ elements: [shape('parsed')], warnings: [] });
    const board = createTestBoard();
    const output = await run('write mermaid "flowchart TD"', board);
    expect(output.text).toContain(`shape:${board.children[0].id} `);
    expect(output.text).not.toContain('parsed "');
  });

  it('caps grep output', async () => {
    const elements = Array.from({ length: 150 }, (_, index) => shape(`s${index}`, 'match'));
    const output = await run('grep match', createTestBoard(elements));
    expect(output.text).toContain('Found 150 matches');
    expect(output.text).toContain('... (50 more matches)');
    expect(output.text.split('\n')).toHaveLength(102);
  });

  it('places new elements outside a board that fills the search grid', async () => {
    const board = createTestBoard([shape('huge', '', { points: [[-10, -10], [99999, 99999]] })]);
    await run('touch shape Box', board);
    expect(board.children[1].points?.[0][0]).toBeGreaterThan(99999);
  });
});
