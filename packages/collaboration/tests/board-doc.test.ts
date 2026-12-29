import { ThemeColorMode } from '@plait/core';
import { expect, it } from 'vitest';
import * as Y from 'yjs';
import { BoardDoc } from '../src/board-doc';
import type { BoardElement } from '../src/types';

const light = { themeColorMode: ThemeColorMode.default };
const dark = { themeColorMode: ThemeColorMode.dark };
const rect = (id: string, x = 0): BoardElement => ({ id, type: 'geometry', points: [[x, 0], [x + 1, 1]] });
const receive = (doc: BoardDoc, from: BoardDoc) => Y.applyUpdate(doc.ydoc, Y.encodeStateAsUpdate(from.ydoc));

function copy(from: BoardDoc): BoardDoc {
  const doc = new BoardDoc();
  receive(doc, from);
  return doc;
}

function seed(...elements: BoardElement[]): BoardDoc {
  const doc = new BoardDoc();
  doc.seedIfNew(elements, light);
  return doc;
}

it('sends only what changed on a board that shows an older copy', () => {
  const cloud = seed(rect('moved'), rect('gone'), rect('mine'));
  const shown = cloud.read();
  cloud.markShown(shown);
  cloud.write([rect('moved', 9), rect('mine'), rect('new')]);

  const reopened = copy(cloud);
  reopened.markShown(shown);
  reopened.write([rect('moved'), rect('gone'), rect('mine', 5)]);

  expect(reopened.read()).toEqual([rect('moved', 9), rect('mine', 5), rect('new')]);
});

it('leaves another device’s theme alone until this board changes its own', () => {
  const doc = seed(rect('a'));
  doc.markShown(doc.read(), light);
  const other = copy(doc);
  other.markShown(other.read(), light);
  other.write(other.read(), dark);
  receive(doc, other);

  doc.write([rect('a', 5)], light);
  expect(doc.theme).toEqual(dark);
  doc.markShown(doc.read(), dark);
  doc.write(doc.read(), light);
  expect(doc.theme).toEqual(light);
});

it('reads the rest of a board that holds one endlessly nested element', () => {
  let nested: object = {};
  for (let depth = 0; depth < 100_000; depth++) nested = { data: nested };
  const doc = seed(rect('a'));
  doc.ydoc.getMap('elements').set('hostile', { ...rect('hostile'), ...nested });
  expect(doc.read()).toEqual([rect('a')]);
});
