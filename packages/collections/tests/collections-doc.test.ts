import { describe, expect, it } from 'vitest';
import { CollectionsDoc, suggestIcon } from '@thinkix/collections';

function copyOf(doc: CollectionsDoc): CollectionsDoc {
  const copy = new CollectionsDoc();
  copy.receive(doc.encode());
  return copy;
}

function meet(a: CollectionsDoc, b: CollectionsDoc): void {
  a.receive(b.encode());
  b.receive(a.encode());
  expect(a.read()).toEqual(b.read());
}

describe('CollectionsDoc', () => {
  it('keeps what two devices changed while apart', () => {
    const phone = new CollectionsDoc();
    const travel = phone.addCollection({ name: 'Travel' });
    const client = phone.addTag({ name: 'client' });
    const laptop = copyOf(phone);

    phone.editCollection(travel, { name: 'Trips' });
    phone.moveBoards(['rome'], travel);
    phone.tagBoards(['rome'], client, true);
    laptop.editCollection(travel, { color: 'red' });
    laptop.moveBoards(['oslo'], travel);
    laptop.addCollection({ name: 'Work' });
    meet(phone, laptop);

    const { collections, collectionOf, tagsOf } = laptop.read();
    expect(collections).toMatchObject([{ name: 'Trips', color: 'red', icon: 'airplane-tilt' }, { name: 'Work' }]);
    expect(collectionOf).toEqual(new Map([['rome', travel], ['oslo', travel]]));
    expect(tagsOf).toEqual(new Map([['rome', [client]]]));
  });

  it('takes back everything one reply changed together, and nothing before it', () => {
    const doc = new CollectionsDoc();
    const travel = doc.addCollection({ name: 'Travel' });
    doc.change(() => doc.moveBoards(['rome']), 'reply');
    doc.change(() => doc.addTag({ name: 'client' }), 'reply');
    doc.change(() => doc.moveBoards(['rome'], travel), 'reply');
    doc.undo();
    expect(doc.read()).toMatchObject({ collections: [{ name: 'Travel' }], tags: [], collectionOf: new Map() });
    doc.change(() => doc.addTag({ name: 'draft' }), 'reply');
    doc.undo();
    expect(doc.read().collections).toHaveLength(1);
    doc.undo();
    expect(doc.read().collections).toHaveLength(0);
  });

  it('has nothing to take back when nothing changed', () => {
    const doc = new CollectionsDoc();
    const travel = doc.addCollection({ name: 'Travel' });
    expect(doc.change(() => doc.removeCollection(travel), 'reply').isNewStep).toBe(true);
    expect(doc.change(() => doc.removeCollection(travel), 'next').isNewStep).toBe(false);
  });

  it('takes back one step only, also when another device already undid it', () => {
    const phone = new CollectionsDoc();
    const travel = phone.addCollection({ name: 'Travel' });
    const work = phone.addCollection({ name: 'Work' });
    phone.moveBoards(['rome'], travel);
    const laptop = copyOf(phone);
    laptop.moveBoards(['rome'], work);
    phone.receive(laptop.encode());
    expect(phone.undo()).toBe(false);
    expect(phone.read().collections).toHaveLength(2);
    phone.undo();
    expect(phone.read().collections).toHaveLength(1);
  });

  it('takes back one change at a time, and leaves what another device did', () => {
    const phone = new CollectionsDoc();
    const travel = phone.addCollection({ name: 'Travel' });
    phone.moveBoards(['rome', 'oslo'], travel);
    phone.change(() => {
      phone.removeCollection(travel);
      phone.addTag({ name: 'client' });
    });
    expect(phone.read()).toMatchObject({ collections: [], collectionOf: new Map() });

    const laptop = copyOf(phone);
    laptop.addCollection({ name: 'Work' });
    phone.receive(laptop.encode());
    phone.undo();
    expect(phone.read().collections.map(({ name }) => name)).toEqual(['Travel', 'Work']);
    expect(phone.read().tags).toEqual([]);
    expect(phone.read().collectionOf.size).toBe(2);
    phone.undo();
    expect(phone.read().collectionOf.size).toBe(0);
    meet(phone, laptop);
  });

  it('gives each new collection the next free colour', () => {
    const doc = new CollectionsDoc();
    const [first] = ['One', 'Two', 'Three'].map((name) => doc.addCollection({ name }));
    doc.removeCollection(first);
    doc.addCollection({ name: 'Zed' });
    expect(doc.read().collections.map(({ name, color }) => [name, color])).toEqual([['Three', 'green'], ['Two', 'teal'], ['Zed', 'blue']]);
  });
});

it.each([
  ['Client deals', 'briefcase'],
  ['Trips 2027', 'calendar-blank'],
  ['Trav', 'airplane-tilt'],
  ['Zzz', 'cards-three'],
])('suggests an icon for %s', (name, icon) => expect(suggestIcon(name)).toBe(icon));
