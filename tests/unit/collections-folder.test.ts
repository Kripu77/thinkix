import { createBoard } from '@plait/core';
import { CollectionsDoc } from '@thinkix/collections';
import { expect, it, vi } from 'vitest';
import { executeRun, type RunOptions } from '@/features/agent/tools/run-tool';

const BOARDS = [
  { id: 'b1', name: 'Plan' },
  { id: 'b2', name: 'Travel' },
  { id: 'b3', name: 'Twin' },
  { id: 'b4', name: 'Twin' },
  { id: 'b5', name: 'Q1/Q2 goals' },
  { id: 'b6', name: 'tags' },
];

function setUp(options: Partial<RunOptions> = {}) {
  const doc = new CollectionsDoc();
  const toasts: string[] = [];
  const onBoardRename = vi.fn(async () => {});
  const onBoardCreate = vi.fn();
  const run = (command: string, more: Partial<RunOptions> = {}) =>
    executeRun(command, {
      board: createBoard([], {}),
      currentBoardId: 'b1',
      currentBoardName: 'Plan',
      boards: BOARDS,
      onBoardRename,
      onBoardCreate,
      collections: {
        read: async () => doc.read(),
        change: async (words, apply) => {
          toasts.push(words);
          return doc.change(() => apply(doc));
        },
      },
      ...options,
      ...more,
    });
  const sort = () => {
    const { collections, tags, collectionOf, tagsOf } = doc.read();
    const nameOf = (id: string) => [...collections, ...tags].find((entry) => entry.id === id)?.name;
    return {
      collections: collections.map(({ name, icon, color }) => `${name} ${icon} ${color}`),
      tags: tags.map(({ name, color }) => `${name} ${color}`),
      places: Object.fromEntries([...collectionOf].map(([board, id]) => [board, nameOf(id)])),
      boardTags: Object.fromEntries([...tagsOf].map(([board, ids]) => [board, ids.map(nameOf)])),
    };
  };
  return { doc, toasts, run, sort, onBoardRename, onBoardCreate };
}

it('sorts boards, and shows it in ls', async () => {
  const { run, sort, onBoardCreate } = setUp();
  const made = await run('mkdir collections/Travel && mv Travel /Plan/ collections/travel/ && patch /Plan/ tags="+big client,+draft"');
  expect(made).toMatchObject({ exitCode: 0 });
  expect(sort()).toMatchObject({ collections: ['Travel airplane-tilt blue'], places: { b1: 'Travel', b2: 'Travel' }, boardTags: { b1: ['big client', 'draft'] } });
  expect(onBoardCreate).not.toHaveBeenCalled();

  const { text } = await run('ls /');
  expect(text.split('\n').slice(0, 3)).toEqual([
    '/Plan/ (id: b1) [current] | collection: Travel | tags: big client, draft',
    '/Travel/ (id: b2) | collection: Travel',
    '/Twin/ (id: b3)',
  ]);
  expect((await run('ls collections/')).text).toContain('collections/Travel | icon=airplane-tilt color=blue | 2 boards');
  expect((await run('ls collections/Travel')).text.split('\n')).toHaveLength(2);
  expect((await run('ls tags')).text).toContain('tags/draft | color=teal | 1 board');
  expect((await run('grep dra tags/')).text).toMatch(/^tags\/draft .*$/);
});

it('changes, renames and removes without losing a board', async () => {
  const { run, sort } = setUp();
  await run('mkdir collections/Travel ; mkdir tags/client ; mv b1 b5 collections/Travel ; patch b1 tags=+client');
  await run('patch collections/Travel icon=plane color=Red ; patch tags/client color=pink');
  await run('mv collections/Travel collections/travel ; mv tags/client tags/customer');
  expect(sort()).toMatchObject({ collections: ['travel airplane-tilt red'], tags: ['customer pink'] });

  await run('mv "collections/travel/Q1/Q2 goals" /');
  expect(sort().places).toEqual({ b1: 'travel' });
  expect((await run('rm collections/travel && rm tags/customer')).text).toContain('Every board is still there');
  expect(sort()).toEqual({ collections: [], tags: [], places: {}, boardTags: {} });
});

it('moves many boards in one step', async () => {
  const { run, sort, doc, toasts } = setUp();
  await run('mkdir collections/Work && mv b1 b2 b3 collections/Work');
  expect(toasts).toEqual(['Made Work', 'Moved 3 boards to Work']);
  doc.undo();
  expect(sort()).toMatchObject({ collections: [expect.stringContaining('Work')], places: {} });
});

it.each([
  ['mv Plan collections/Nope', 'There is A/B, Travel, Work'],
  ['mv Twin collections/Work', 'b3 -> Twin, b4 -> Twin'],
  ['mv b1 Nope collections/Work', 'No such board'],
  ['mv Plan collections/', 'Say which collection'],
  ['mv Plan tags/client', 'tags=+<tag>'],
  ['mv collections/Travel /', 'collections/Travel/<board>'],
  ['mv collections/Travel/Plan /', 'Plan: No such board'],
  ['mv collections/Travel collections/work', 'Work is there already'],
  ['mv collections/Travel collections/Work/Trips', 'only one level'],
  ['mv tags/client collections/Work', 'To rename it'],
  ['mkdir collections/travel', 'Travel is there already'],
  ['mkdir collections/Work/Trips', 'only one level'],
  ['mkdir "collections/ "', 'needs a name'],
  [`mkdir tags/${'a'.repeat(61)}`, 'at most 60'],
  ['patch collections/Travel color=red icon=zzz', 'airplane-tilt'],
  ['patch collections/Travel color=beige', 'violet'],
  ['patch collections/Travel name=Trips', 'Rename with mv'],
  ['patch tags/client icon=heart', 'only color=<name>'],
  ['patch Plan tags=+new,-nope', 'There is client'],
  ['patch Plan tags=client', 'Put + or -'],
  ['patch Plan tags=+new,+NEW', 'once'],
  ['patch /Plan/ color=blue', 'tags=+<tag>'],
  ['rm collections/Nope', 'No such collection'],
  ['rm collections/Travel/Travel', 'No such collection'],
  ['rm collections/Travel Work', 'one at a time'],
  ['cp collections/Travel', 'Use mkdir, mv, patch or rm'],
])('refuses %s, says why and changes nothing', async (command, reason) => {
  const { run, doc, toasts, onBoardRename, onBoardCreate } = setUp();
  doc.change(() => {
    doc.addCollection({ name: 'Work' });
    doc.addCollection({ name: 'A/B' });
    doc.moveBoards(['b2'], doc.addCollection({ name: 'Travel' }));
    doc.addTag({ name: 'client' });
  });
  const before = doc.encode();
  expect(await run(command)).toMatchObject({ exitCode: 1, text: expect.stringContaining(reason) });
  expect(doc.encode()).toEqual(before);
  expect(toasts).toEqual([]);
  expect(onBoardRename).not.toHaveBeenCalled();
  expect(onBoardCreate).not.toHaveBeenCalled();
});

it.each(['mv b1 collections/Work', 'mv b2 /', 'patch b1 tags=+client', 'patch b2 tags=-client'])(
  'shows no Undo for %s when it is like that already',
  async (command) => {
    const { run, toasts } = setUp();
    await run('mkdir collections/Work && mv b1 collections/Work && patch b1 tags=+client');
    toasts.length = 0;
    expect(await run(command)).toMatchObject({ exitCode: 0, text: expect.stringContaining('like that already') });
    expect(toasts).toEqual([]);
  },
);

it('asks for an id when two devices made the same collection', async () => {
  const { run, sort, doc } = setUp();
  const id = doc.addCollection({ name: 'Work' });
  doc.addCollection({ name: 'Work' });
  expect((await run('rm collections/Work')).text).toContain(`${id} -> Work`);
  expect(await run(`rm collections/${id}`)).toMatchObject({ exitCode: 0 });
  expect(sort().collections).toHaveLength(1);
});

it('says so when it could not be saved', async () => {
  const { run } = setUp({ collections: { read: async () => new CollectionsDoc().read(), change: async () => undefined } });
  expect(await run('mkdir collections/Work')).toMatchObject({ exitCode: 1, text: expect.stringContaining('not saved') });
});

it.each(['ls collections/', 'mv b1 collections/Salaries', 'patch b1 tags=+x', 'rm collections/Salaries'])(
  'keeps %s out of reach while a board is shared',
  async (command) => {
    const { run, doc, sort, onBoardRename } = setUp({ isShared: true });
    doc.moveBoards(['b1'], doc.addCollection({ name: 'Salaries' }));
    const { exitCode, text } = await run(command);
    expect([exitCode, text]).toEqual([1, expect.stringContaining('This board is shared')]);
    expect((await run('ls /')).text).toBe('/Plan/ (id: b1) [current]');
    expect(sort()).toMatchObject({ collections: ['Salaries cards-three blue'], tags: [] });
    expect(onBoardRename).not.toHaveBeenCalled();
  },
);

it('still renames a board, also one called like a folder', async () => {
  const { run, onBoardRename } = setUp();
  await run('mv /tags/ /labels/ ; mv /Plan/ "/Q1 plan/"');
  expect(onBoardRename.mock.calls).toEqual([['b6', 'labels'], ['b1', 'Q1 plan']]);
});

it('does not exist without a source, as on the MCP server', async () => {
  const { run, onBoardRename } = setUp({ collections: undefined });
  expect((await run('rm collections/Work')).text).toContain('No such element');
  await run('mv Plan collections/Work');
  expect(onBoardRename.mock.calls).toEqual([['b1', 'collections/Work']]);
});
