import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBoard, idCreator, RectangleClient, type PlaitBoard } from '@plait/core';
import { isFrame } from '@thinkix/plait-utils';
import { executeRun, type RunOptions } from '@/features/agent/tools/run-tool';
import { getElementText } from '@/features/agent/tools/serializer';
import { listBoardFiles } from '@/features/templates/list';

function createTestBoard(): PlaitBoard {
  const board = createBoard([], {});
  board.getRectangle = ({ points }) => RectangleClient.getRectangleByPoints(points!);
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

  it('adds a template with the new words in it, without what was left out or the example votes', async () => {
    const board = createTestBoard();
    const onBoardPersist = vi.fn();
    const path = '/templates/team/team-retro';
    const parts = (await run(`cat ${path}`)).text;
    const idOf = (words: string) => new RegExp(`:([\\w-]+)[^"\n]* "${words}"`).exec(parts)![1];
    const copy = `cp ${path} ${idOf('How did this month go\\?')}="Launch retro" text:${idOf('Friday lunch together')}=`;
    const { summary } = await run(`${copy} && ${copy}`, { board, onBoardPersist });

    const words = board.children.map(getElementText);
    expect(words.filter((text) => text === 'Launch retro')).toHaveLength(2);
    expect(words).not.toContain('How did this month go?');
    expect(words).not.toContain('Friday lunch together');
    expect(board.children.filter(({ shape }) => shape === 'ellipse')).toEqual([]);
    expect(new Set(board.children.map(({ id }) => id)).size).toBe(board.children.length);
    expect(summary).toBe('Added “Team retro”, plus 1 more change');
    expect(onBoardPersist).toHaveBeenCalledTimes(2);
  });

  it('names a frame with the new words, and keeps its name when they are blank', async () => {
    const board = createTestBoard();
    const [first, second] = ['retro-full-section-1', 'retro-full-section-2'];
    await run(`cp /templates/team/team-retro-full ${first}=" Say hello " ${second}=" "`, { board });
    const names = board.children.filter(isFrame).map(({ name }) => name);
    expect(names.slice(0, 2)).toEqual(['Say hello', 'Did we keep our promises?']);
  });

  it('finds a template by its name when the group is a guess', async () => {
    const { exitCode, text } = await run('ls /templates/retro');
    expect(exitCode).toBe(0);
    expect(text.split('\n').map((line) => line.split(' | ')[0])).toEqual(['/templates/team/team-retro', '/templates/team/team-retro-full']);
  });

  it('leaves out the arrows of a box that was left out', async () => {
    const board = createTestBoard();
    const parts = (await run('cat /templates/study/essay-plan')).text;
    const [, arrow, box] = /line:([\w-]+) id:[\w-]+ -> id:([\w-]+)/.exec(parts)!;
    const all = parts.match(/^(shape|sticky|text|line):/gm)!.length;
    await run(`cp /templates/study/essay-plan ${box}=`, { board });
    expect(arrow).toBeTruthy();
    expect(board.children.length).toBeLessThanOrEqual(all - 2);
  });

  it.each([
    ['ls /templates/nope', '/templates/home/trip-plan |'],
    ['cat /templates/team/nope', '/templates/team/team-retro |'],
    ['cp /templates/team', '/templates/team/team-retro |'],
    ['cp /templates/team/team-retro /Plan/', 'use cd or mkdir first'],
    ['cp /templates/team/team-retro nope="Hi"', 'No such part'],
    ['cp a /templates/team/', 'takes one thing'],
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
