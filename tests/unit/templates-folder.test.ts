import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBoard, idCreator, RectangleClient, type PlaitBoard } from '@plait/core';
import { executeRun, type RunOptions } from '@/features/agent/tools/run-tool';
import { listBoardFiles } from '@/features/templates/list';

function createTestBoard(): PlaitBoard {
  const board = createBoard([], {});
  board.getRectangle = ({ points }) => RectangleClient.getRectangleByPoints(points!);
  // Like Plait, pasting gives every element a new id.
  board.insertFragment = (fragment) => {
    fragment?.elements?.forEach((element) => {
      board.apply({ type: 'insert_node', node: { ...element, id: idCreator() }, path: [board.children.length] });
    });
  };
  return board;
}

const run = (command: string, options: Partial<RunOptions> = {}) =>
  executeRun(command, { board: createTestBoard(), currentBoardId: 'board-1', currentBoardName: 'Plan', ...options });

describe('templates folder', () => {
  beforeEach(() => {
    // There is no page here, so there is no view to move.
    vi.stubGlobal('requestAnimationFrame', undefined);
    vi.stubGlobal('fetch', async (path: string) => {
      const file = path.replace('/templates/', '');
      return Response.json(JSON.parse(readFileSync(`features/templates/boards/${file}.json`, 'utf8')).elements);
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('lists the names in each group, then what each is for, and finds one by a word it does not show', async () => {
    const { text, summary } = await run('ls /templates');
    const names = text.split('\n').flatMap((line) => /^\/templates\/[a-z]+\/ \| (.+)/.exec(line)?.[1].split(', '));
    expect(names.toSorted()).toEqual(listBoardFiles().toSorted());
    expect(summary).toBe('Looked at the templates');

    const { text: team } = await run('ls templates/Team/');
    expect(team.split('\n').every((line) => /^\/templates\/team\/[\w-]+ \| .+/.test(line))).toBe(true);
    expect((await run('grep kanban /templates')).text).toMatch(/^\/templates\/team\/task-board \| .+$/);
  });

  it('reads a template without touching the board', async () => {
    const board = createTestBoard();
    const { text, summary } = await run('cat /templates/team/team-retro', { board });
    expect(text).toContain('"Went well"');
    expect(summary).toBe('Read the template “Team retro”');
    expect(board.children).toEqual([]);
  });

  it('adds every part of a big template with a new id each time, names them all, and saves', async () => {
    const board = createTestBoard();
    const onBoardPersist = vi.fn();
    const { text, summary } = await run('cp /templates/team/team-retro-full && cp templates/team/team-retro-full .', { board, onBoardPersist });
    const ids = board.children.map(({ id }) => id);
    expect(ids.length).toBeGreaterThan(200);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.filter((id) => !text.includes(`:${id} `))).toEqual([]);
    expect(summary).toBe('Added “Team retro”, plus 1 more change');
    expect(onBoardPersist).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['ls /templates/nope', '/templates/home/trip-plan |'],
    ['cat /templates/team/nope', '/templates/team/team-retro |'],
    ['cp /templates/team', '/templates/team/team-retro |'],
    ['cp /templates/team/team-retro /Plan/', 'use cd or mkdir first'],
    ['cp a /templates/team/', 'one path at a time'],
    ['echo "Hi" >> /templates/team/team-retro', 'read only'],
    ['mv /templates/team/team-retro /templates/home/', 'read only'],
    ['mkdir /templates/mine', 'cannot be made in here'],
    ['rm /templates/team/team-retro', 'No such element'],
  ])('refuses %s', async (command, reason) => {
    const board = createTestBoard();
    const onBoardCreate = vi.fn();
    const { text, exitCode } = await run(command, { board, onBoardCreate });
    expect(exitCode).toBe(1);
    expect(text).toContain(reason);
    expect(board.children).toEqual([]);
    expect(onBoardCreate).not.toHaveBeenCalled();
  });

  it('still opens a board called templates', async () => {
    const onBoardSwitch = vi.fn(async () => null);
    await run('cd board-2', { boards: [{ id: 'board-2', name: 'templates', elementCount: 0 }], onBoardSwitch });
    expect(onBoardSwitch).toHaveBeenCalledWith('board-2');
  });
});
