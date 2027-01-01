import * as Y from 'yjs';
import { COLLECTION_COLORS, isColor, isIcon, pickNextColor, PLAIN_ICON, suggestIcon, type CollectionColor, type CollectionIcon } from './looks';

export interface Tag {
  id: string;
  name: string;
  color: CollectionColor;
}

export interface Collection extends Tag {
  icon: CollectionIcon;
}

export interface CollectionsState {
  collections: Collection[];
  tags: Tag[];
  collectionOf: Map<string, string>;
  tagsOf: Map<string, string[]>;
}

export const NO_COLLECTIONS: CollectionsState = { collections: [], tags: [], collectionOf: new Map(), tagsOf: new Map() };
export const MAX_NAME_LENGTH = 60;

const LOCAL = Symbol('local');

type Entry = Y.Map<unknown>;
const toName = (name: string) => name.trim().slice(0, MAX_NAME_LENGTH);
const byName = (a: Tag, b: Tag) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
const toPair = (boardId: string, tagId: string) => `${tagId}/${boardId}`;

function readTag(id: string, entry: unknown): Tag[] {
  if (!(entry instanceof Y.Map)) return [];
  const name = entry.get('name');
  const color = entry.get('color');
  if (typeof name !== 'string' || !name) return [];
  return [{ id, name, color: isColor(color) ? color : COLLECTION_COLORS[0] }];
}

export class CollectionsDoc {
  private readonly ydoc = new Y.Doc();
  private readonly collections = this.ydoc.getMap<Entry>('collections');
  private readonly places = this.ydoc.getMap<string>('places');
  private readonly tags = this.ydoc.getMap<Entry>('tags');
  private readonly boardTags = this.ydoc.getMap<true>('boardTags');
  private readonly undoManager = new Y.UndoManager([this.collections, this.places, this.tags, this.boardTags], {
    trackedOrigins: new Set([LOCAL]),
    captureTimeout: 0,
  });

  private group?: string;

  receive(update: Uint8Array): void {
    Y.applyUpdate(this.ydoc, update);
  }

  encode(): Uint8Array {
    return Y.encodeStateAsUpdate(this.ydoc);
  }

  change<Result>(apply: () => Result, group?: string): { result: Result; isNewStep: boolean; isMerged: boolean } {
    const { undoStack } = this.undoManager;
    const count = undoStack.length;
    const isMerged = group !== undefined && group === this.group;
    this.undoManager.captureTimeout = isMerged ? Infinity : 0;
    const result = this.write(apply);
    this.undoManager.captureTimeout = 0;
    const isNewStep = undoStack.length > count;
    if (isNewStep) this.group = group;
    return { result, isNewStep, isMerged };
  }

  undo(): boolean {
    this.group = undefined;
    const { undoStack } = this.undoManager;
    // Yjs goes on to older steps when the last one has nothing left to undo.
    const older = undoStack.splice(0, undoStack.length - 1);
    const hasUndone = this.undoManager.undo() !== null;
    undoStack.unshift(...older);
    return hasUndone;
  }

  // Another device may have written anything here.
  read(): CollectionsState {
    const tags = [...this.tags].flatMap(([id, entry]) => readTag(id, entry)).sort(byName);
    const collections = [...this.collections]
      .flatMap(([id, entry]) =>
        readTag(id, entry).map((tag) => {
          const icon = entry.get('icon');
          return { ...tag, icon: isIcon(icon) ? icon : PLAIN_ICON };
        }),
      )
      .sort(byName);

    const collectionIds = new Set(collections.map(({ id }) => id));
    const collectionOf = new Map([...this.places].filter(([, id]) => collectionIds.has(id)));
    const order = new Map(tags.map(({ id }, index) => [id, index]));
    const tagsOf = new Map<string, string[]>();
    for (const pair of this.boardTags.keys()) {
      const [tagId, boardId] = pair.split(/\/(.*)/s);
      if (!order.has(tagId)) continue;
      const ids = tagsOf.get(boardId) ?? [];
      tagsOf.set(boardId, ids);
      ids.push(tagId);
    }
    for (const ids of tagsOf.values()) ids.sort((a, b) => order.get(a)! - order.get(b)!);
    return { collections, tags, collectionOf, tagsOf };
  }

  addCollection({ name, icon = suggestIcon(name), color = pickNextColor(this.read().collections) }: Partial<Omit<Collection, 'id'>> & { name: string }): string {
    return this.add(this.collections, { name: toName(name), icon, color });
  }

  addTag({ name, color = pickNextColor(this.read().tags) }: Partial<Omit<Tag, 'id'>> & { name: string }): string {
    return this.add(this.tags, { name: toName(name), color });
  }

  editCollection(id: string, changes: Partial<Omit<Collection, 'id'>>): void {
    this.edit(this.collections.get(id), changes);
  }

  editTag(id: string, changes: Partial<Omit<Tag, 'id'>>): void {
    this.edit(this.tags.get(id), changes);
  }

  removeCollection(id: string): void {
    this.write(() => this.collections.delete(id));
  }

  removeTag(id: string): void {
    this.write(() => this.tags.delete(id));
  }

  moveBoards(boardIds: string[], collectionId?: string): void {
    this.write(() => {
      for (const boardId of boardIds) {
        if (!collectionId) this.places.delete(boardId);
        else if (this.places.get(boardId) !== collectionId) this.places.set(boardId, collectionId);
      }
    });
  }

  tagBoards(boardIds: string[], tagId: string, isOn: boolean): void {
    this.write(() => {
      for (const pair of boardIds.map((boardId) => toPair(boardId, tagId))) {
        if (!isOn) this.boardTags.delete(pair);
        else if (!this.boardTags.has(pair)) this.boardTags.set(pair, true);
      }
    });
  }

  private write<Result>(apply: () => Result): Result {
    return this.ydoc.transact(apply, LOCAL);
  }

  private add(entries: Y.Map<Entry>, values: Partial<Collection>): string {
    const id = crypto.randomUUID();
    this.write(() => entries.set(id, new Y.Map(Object.entries(values))));
    return id;
  }

  private edit(entry: Entry | undefined, { name, ...look }: Partial<Collection>): void {
    const changes = Object.entries({ ...look, ...(name && { name: toName(name) }) });
    this.write(() => changes.forEach(([key, value]) => entry?.set(key, value)));
  }
}
