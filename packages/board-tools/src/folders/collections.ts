import {
  COLLECTION_COLORS,
  COLLECTION_ICONS,
  COLLECTION_WORDS,
  findIcons,
  isColor,
  isIcon,
  MAX_NAME_LENGTH,
  type Collection,
  type CollectionsDoc,
  type CollectionsState,
  type Tag,
} from '@thinkix/collections';
import { describeBoards, trimSlashes } from '../commands/boards';
import { pluralize, succeed, type BoardDirectory, type CommandContext, type CommandResult } from '../commands/command';
import { splitPath, type Folder } from './folder';

export interface CollectionsSource {
  read: () => Promise<CollectionsState>;
  change: <Result>(words: string, apply: (doc: CollectionsDoc) => Result) => Promise<Result | undefined>;
}

type Kind = 'collections' | 'tags';

interface Place {
  kind: Kind;
  path: string[];
}

const NOUNS = { collections: COLLECTION_WORDS.one, tags: 'tag' };
const SIGNED_TAG = /^([+-])(.+)$/;

const isKind = (name: string): name is Kind => Object.hasOwn(NOUNS, name);

export function findPlace(reference: string, { collections }: CommandContext): Place | null {
  const [kind = '', ...path] = splitPath(reference);
  return collections && isKind(kind) ? { kind, path } : null;
}

export const isPlacePath = (reference: string) => isKind(splitPath(reference)[0] ?? '');

export function organises(name: string, args: string[]): boolean {
  if (name === 'patch' && args.some((arg) => arg.startsWith('tags='))) return true;
  if (name === 'mv' && args.at(-1) === '/') return true;
  return args.some((arg) => isPlacePath(arg) && splitPath(arg).length > 1);
}

function getSource({ collections, isShared }: CommandContext): CollectionsSource {
  if (!collections) throw new Error('No such folder');
  if (isShared) throw new Error('This board is shared, so collections and tags are out of reach until the person leaves the room');
  return collections;
}

async function save(ctx: CommandContext, words: string, apply: (doc: CollectionsDoc) => void): Promise<CommandResult> {
  const isSaved = await getSource(ctx).change(words, (doc) => {
    apply(doc);
    return true;
  });
  if (!isSaved) throw new Error('That was not saved. There may be no space left on this device');
  return succeed(words, { summary: words });
}

const isSameName = (one: string, other: string) => one.toLowerCase() === other.toLowerCase();

function findMatches<Entry extends BoardDirectory>(entries: Entry[], reference: string): Entry[] {
  const exact = entries.filter(({ id }) => id === reference);
  if (exact.length > 0) return exact;
  const sameCase = entries.filter(({ name }) => name === reference);
  return sameCase.length > 0 ? sameCase : entries.filter(({ name }) => isSameName(name, reference));
}

function pick<Entry extends BoardDirectory>(entries: Entry[], reference: string, noun: string, hint: string): Entry {
  if (!reference) throw new Error(`Say which ${noun}. ${hint}`);
  const matches = findMatches(entries, reference);
  if (matches.length === 0) throw new Error(`${reference}: No such ${noun}. ${hint}`);
  if (matches.length > 1) {
    throw new Error(`${reference}: more than one ${noun} has this name. Use an id: ${matches.map(({ id, name }) => `${id} -> ${name}`).join(', ')}`);
  }
  return matches[0];
}

const toReference = (path: string[]) => path.join('/').trim();

function pickPlace(state: CollectionsState, { kind, path }: Place): Collection | Tag {
  const names = state[kind].map(({ name }) => name).join(', ');
  const hint = `${names ? `There is ${names}` : 'There are none yet'}. mkdir ${kind}/<name> makes one`;
  return pick<Collection | Tag>(state[kind], toReference(path), NOUNS[kind], hint);
}

function pickBoard(state: CollectionsState, reference: string, ctx: CommandContext): BoardDirectory {
  const place = findPlace(reference, ctx);
  if (!place || place.path.length === 0) return pick(ctx.boards, trimSlashes(reference), 'board', 'ls / lists them');
  if (place.kind === 'tags') throw new Error(`${reference}: This is a tag, not a board`);

  const { path } = place;
  const depth = path.findLastIndex((_, index) => index > 0 && findMatches(state.collections, toReference(path.slice(0, index))).length > 0);
  const collection = pickPlace(state, { ...place, path: depth > 0 ? path.slice(0, depth) : path });
  const inside = ctx.boards.filter(({ id }) => state.collectionOf.get(id) === collection.id);
  return pick(inside, depth > 0 ? toReference(path.slice(depth)) : '', 'board', `ls collections/${collection.name} lists them`);
}

function checkNewName(entries: Tag[], name: string, renamedId?: string): string {
  if (!name) throw new Error('It needs a name');
  if (name.includes('/')) throw new Error(`${name}: there is only one level, so a name cannot have a /`);
  if (name.length > MAX_NAME_LENGTH) throw new Error(`A name can have at most ${MAX_NAME_LENGTH} characters`);
  const taken = entries.find((entry) => entry.id !== renamedId && isSameName(entry.name, name));
  if (taken) throw new Error(`${taken.name} is there already`);
  return name;
}

async function readLines({ kind, path }: Place, ctx: CommandContext): Promise<string[]> {
  const state = await getSource(ctx).read();
  const findBoards = ({ id }: Tag) =>
    ctx.boards.filter((board) => (kind === 'tags' ? state.tagsOf.get(board.id)?.includes(id) : state.collectionOf.get(board.id) === id));
  if (path.length > 0) return describeBoards(ctx, findBoards(pickPlace(state, { kind, path })));

  return state[kind].map((entry) => {
    const look = 'icon' in entry ? `icon=${entry.icon} color=${entry.color}` : `color=${entry.color}`;
    return `${kind}/${entry.name} | ${look} | ${pluralize(findBoards(entry).length, 'board')} | id: ${entry.id}`;
  });
}

async function refuseChange(): Promise<never> {
  throw new Error('That does not work here. Use mkdir, mv, patch or rm');
}

function createFolder(kind: Kind): Folder {
  const summary = `Looked at your ${kind === 'tags' ? kind : COLLECTION_WORDS.many}`;
  const list: Folder['list'] = async (path, ctx) => {
    const lines = await readLines({ kind, path }, ctx);
    const nothing = path.length > 0 ? 'No boards in here.' : `None yet. mkdir ${kind}/<name> makes one.`;
    return succeed(lines.join('\n') || nothing, { summary });
  };
  return {
    list,
    read: list,
    async search(path, ctx, words) {
      const pattern = words.join(' ');
      const lines = await readLines({ kind, path }, ctx);
      const matches = lines.filter((line) => line.toLowerCase().includes(pattern.toLowerCase()));
      return succeed(matches.join('\n') || `Nothing matching "${pattern}"`, { summary });
    },
    append: refuseChange,
    move: refuseChange,
    copy: refuseChange,
  };
}

export const placeFolders: Record<Kind, Folder> = { collections: createFolder('collections'), tags: createFolder('tags') };

export async function makePlace({ kind, path }: Place, ctx: CommandContext): Promise<CommandResult> {
  const state = await getSource(ctx).read();
  const name = checkNewName(state[kind], toReference(path));
  return save(ctx, `Made ${name}`, (doc) => (kind === 'tags' ? doc.addTag({ name }) : doc.addCollection({ name })));
}

export async function removePlace(references: string[], ctx: CommandContext): Promise<CommandResult> {
  const place = findPlace(references[0], ctx);
  if (!place || references.length > 1) throw new Error('Remove one at a time, with quotes around a name that has spaces');
  const { id, name } = pickPlace(await getSource(ctx).read(), place);
  const { output, ...result } = await save(ctx, `Deleted ${name}`, (doc) =>
    place.kind === 'tags' ? doc.removeTag(id) : doc.removeCollection(id),
  );
  return { ...result, output: `${output}. Every board is still there` };
}

async function rename(state: CollectionsState, from: Place, to: Place | null, ctx: CommandContext): Promise<CommandResult> {
  const { kind } = from;
  const { id, name } = pickPlace(state, from);
  if (to?.kind !== kind) {
    const other = kind === 'collections' ? `. To move a board, name it too: collections/${name}/<board>` : '';
    throw new Error(`To rename it: mv ${kind}/<old name> ${kind}/<new name>${other}`);
  }
  const newName = checkNewName(state[kind], toReference(to.path), id);
  return save(ctx, `Renamed ${name} to ${newName}`, (doc) =>
    kind === 'tags' ? doc.editTag(id, { name: newName }) : doc.editCollection(id, { name: newName }),
  );
}

const sayBoards = (boards: BoardDirectory[]) => (boards.length === 1 ? `“${boards[0].name}”` : pluralize(boards.length, 'board'));

export async function movePlaces(references: string[], ctx: CommandContext): Promise<CommandResult> {
  const state = await getSource(ctx).read();
  const target = references.at(-1) ?? '';
  const sources = references.slice(0, -1);
  const from = findPlace(sources[0], ctx);
  const to = findPlace(target, ctx);
  const isWholePlace = from?.kind === 'tags' || (from && findMatches(state.collections, toReference(from.path)).length > 0);
  if (from && from.path.length > 0 && isWholePlace && sources.length === 1) return rename(state, from, to, ctx);

  const boards = sources.map((source) => pickBoard(state, source, ctx));
  if (to?.kind === 'tags') throw new Error('A board gets a tag with patch /<board>/ tags=+<tag>');
  if (!to && target !== '/') throw new Error('Move a board to collections/<name>, or to / to take it out. Rename it with mv "/Old name/" "/New name/"');

  const collection = to ? pickPlace(state, to) : undefined;
  const moving = boards.filter(({ id }) => state.collectionOf.get(id) !== collection?.id);
  if (moving.length === 0) return succeed('Nothing to move, it is like that already');
  const words = collection ? `Moved ${sayBoards(moving)} to ${collection.name}` : `Took ${sayBoards(moving)} out`;
  return save(ctx, words, (doc) => doc.moveBoards(moving.map(({ id }) => id), collection?.id));
}

function readLook(kind: Kind, assignment: string): Partial<Collection> {
  const [key] = assignment.split('=', 1);
  const value = assignment.slice(key.length + 1).toLowerCase();
  if (key === 'color') {
    if (!isColor(value)) throw new Error(`${value}: No such color. There is ${COLLECTION_COLORS.join(', ')}`);
    return { color: value };
  }
  if (key === 'icon' && kind === 'collections') {
    const icon = isIcon(value) ? value : findIcons(value)[0];
    if (!icon) throw new Error(`${value}: No such icon. There is ${COLLECTION_ICONS.join(', ')}`);
    return { icon };
  }
  throw new Error(`${assignment}: only ${kind === 'tags' ? '' : 'icon=<name> and '}color=<name> can change here. Rename with mv`);
}

async function editTags(state: CollectionsState, reference: string, assignments: string[], ctx: CommandContext): Promise<CommandResult> {
  const board = pickBoard(state, reference, ctx);
  const [assignment] = assignments;
  if (assignments.length !== 1 || !assignment.startsWith('tags=')) throw new Error('A board takes one thing here: tags=+<tag>,-<tag>');

  const changes = assignment.slice('tags='.length).split(',').map((item) => {
    const [, sign, name = ''] = SIGNED_TAG.exec(item.trim()) ?? [];
    if (!sign) throw new Error('Put + or - in front of each tag, like tags=+client,-draft');
    const path = [name];
    const isOn = sign === '+';
    const isNew = isOn && findMatches(state.tags, toReference(path)).length === 0;
    return isNew ? { isOn, name: checkNewName(state.tags, toReference(path)) } : { isOn, ...pickPlace(state, { kind: 'tags', path }) };
  });
  const isTwice = changes.some(({ name }, index) => changes.findIndex((change) => isSameName(change.name, name)) !== index);
  if (isTwice) throw new Error('Name each tag once');

  const current = state.tagsOf.get(board.id) ?? [];
  const needed = changes.filter((change) => ('id' in change && current.includes(change.id)) !== change.isOn);
  if (needed.length === 0) return succeed('Nothing to change, it is like that already');
  const words = needed.map(({ isOn, name }) => `${isOn ? '+' : '-'}${name}`).join(', ');
  return save(ctx, `Changed the tags of “${board.name}”: ${words}`, (doc) => {
    for (const change of needed) {
      const tagId = 'id' in change ? change.id : doc.addTag({ name: change.name });
      doc.tagBoards([board.id], tagId, change.isOn);
    }
  });
}

export const isTagging = ([reference, ...assignments]: string[], ctx: CommandContext) =>
  Boolean(ctx.collections) && (reference.startsWith('/') || assignments.some((assignment) => assignment.startsWith('tags=')));

export async function editPlace([reference, ...assignments]: string[], ctx: CommandContext): Promise<CommandResult> {
  const state = await getSource(ctx).read();
  const place = findPlace(reference, ctx);
  const isBoard = !place || assignments.some((assignment) => assignment.startsWith('tags='));
  if (isBoard) return editTags(state, reference, assignments, ctx);

  const { id, name } = pickPlace(state, place);
  const look = Object.assign({}, ...assignments.map((assignment) => readLook(place.kind, assignment)));
  const { output, ...result } = await save(ctx, `Changed ${name}`, (doc) =>
    place.kind === 'tags' ? doc.editTag(id, look) : doc.editCollection(id, look),
  );
  return { ...result, output: `${output}: ${Object.entries(look).map(([key, value]) => `${key}=${value}`).join(' ')}` };
}
