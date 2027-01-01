import type { ParagraphElement } from '@plait/common';
import { RectangleClient, createGroup, idCreator, type PlaitElement, type PlaitGroup, type Point } from '@plait/core';
import { BasicShapes, createGeometryElement, type GeometryShapes } from '@plait/draw';
import { createStickyNoteElement } from '@thinkix/board-tools/elements/sticky-note';
import { FRAME_TYPE, createLinkText, getPicture, readAddress, withLink } from '@thinkix/plait-utils';
import { hasUnsafeUrl, readVideo } from '@thinkix/shared';
import { generateNKeysBetween } from 'fractional-indexing';
import { Changes } from './changes';
import { createInk, createLine } from './lines';
import { createPicture } from './pictures';
import { isBox, isFrameItem, isLine, readDrawing, type BoxItem, type EmbedItem, type Item, type LineItem, type TextItem } from './schema';
import { getFill, getStroke, hasFill } from './style';
import { createFreeText, createShapeText, createText, getAlignment, getTextColor, getOriginalWords, losesFont, type Measure } from './text';

export type { Measure } from './text';

export interface Drawing {
  elements: PlaitElement[];
  changes: string[];
  isSketchy: boolean;
}

const getCorners = (item: Item): [Point, Point] => RectangleClient.getPoints(item);

function getLabels(items: Item[]): Map<string, TextItem> {
  const holders = new Set(items.filter((item) => isBox(item) || item.type === 'arrow').map(({ id }) => id));
  const labels = new Map<string, TextItem>();
  for (const item of items) {
    if (item.type !== 'text' || !item.containerId || !holders.has(item.containerId)) continue;
    if (!labels.has(item.containerId)) labels.set(item.containerId, item);
  }
  return labels;
}

function readLink({ link }: Item, changes: Changes): string | null {
  if (!link) return null;
  if (hasUnsafeUrl({ url: link })) throw new Error('This drawing contains an unsafe link, so it was not opened.');
  const url = readAddress(link);
  if (!url) changes.add('link');
  return url;
}

function getShape({ type, roundness }: BoxItem): GeometryShapes {
  if (type === 'rectangle' && roundness) return BasicShapes.roundRectangle;
  return type as BasicShapes;
}

function createBox(item: BoxItem, label: TextItem | undefined, measure: Measure, changes: Changes): PlaitElement {
  if (item.type === 'stickynote') {
    if (item.created) changes.add('date');
    const note = createStickyNoteElement({ points: getCorners(item) });
    const text = label ? createText(label, getOriginalWords(label), undefined, getTextColor(label, item)) : note.text;
    return { ...note, text, fill: getFill(item), angle: item.angle };
  }

  const text = label ? createShapeText(label, item, measure, changes) : '';
  const style = { ...getStroke(item), fill: getFill(item) };
  return {
    ...createGeometryElement(getShape(item), getCorners(item), text, style, { align: label && getAlignment(label) }),
    angle: item.angle,
    ...(hasFill(item) && { fillStyle: item.fillStyle }),
  };
}

function createEmbed(item: EmbedItem, url: string | null, changes: Changes): PlaitElement {
  const video = url && readVideo(url);
  const points = getCorners(item);
  if (video && item.opacity < 100) changes.add('solid');
  if (video) return { id: idCreator(), type: 'image', angle: item.angle, points, ...getPicture(video) };
  if (url) changes.add('embed');
  const style = { ...getStroke(item), fill: getFill(item) };
  const text = url ? createLinkText(url) : '';
  return { ...createGeometryElement(BasicShapes.roundRectangle, points, text as never, style), angle: item.angle };
}

function isMostlySketchy(items: Item[]): boolean {
  const drawn = items.filter((item) => isBox(item) || isLine(item));
  return drawn.filter(({ roughness }) => roughness > 0).length > drawn.length / 2;
}

function countClipped(elements: PlaitElement[], frames: PlaitElement[]): number {
  return elements.filter(({ frameId, points }) => {
    const frame = frames.find(({ id }) => id === frameId);
    if (!frame || !points) return false;
    const [outer, inner] = [frame.points!, points].map((corners) => RectangleClient.getRectangleByPoints(corners));
    const isInside =
      inner.x >= outer.x &&
      inner.y >= outer.y &&
      inner.x + inner.width <= outer.x + outer.width &&
      inner.y + inner.height <= outer.y + outer.height;
    return !isInside;
  }).length;
}

function getSharedGroupIds(items: Item[]): Set<string> {
  const ids = items.flatMap(({ groupIds }) => groupIds);
  return new Set(ids.filter((id, index) => ids.indexOf(id) !== index));
}

function joinGroups(element: PlaitElement, groupIds: string[], groups: Map<string, PlaitGroup>): void {
  // Excalidraw lists the innermost group first.
  const innermost = groupIds.reduceRight<PlaitGroup | undefined>((parent, id) => {
    const group = groups.get(id) ?? createGroup(parent?.id);
    groups.set(id, group);
    return group;
  }, undefined);
  if (innermost) element.groupId = innermost.id;
}

function createFrames(items: Item[]): Map<string, PlaitElement> {
  const frames = items.filter(isFrameItem);
  const orders = generateNKeysBetween(null, null, frames.length);
  return new Map(
    frames.map((item, index) => [
      item.id,
      { id: idCreator(), type: FRAME_TYPE, name: item.name || `Frame ${index + 1}`, order: orders[index], points: getCorners(item) },
    ]),
  );
}

export async function convertExcalidraw(data: unknown, measure: Measure, isHanddrawn = false): Promise<Drawing> {
  const { items, pictures, background, brokenCount, unknownCount } = readDrawing(data);
  const changes = new Changes();
  const labels = getLabels(items);
  const frames = createFrames(items);
  const groups = new Map<string, PlaitGroup>();

  const createShape = async (item: Item): Promise<PlaitElement | null> => {
    const label = labels.get(item.id);
    const [own, labelled] = [readLink(item, changes), label ? readLink(label, changes) : null];
    const url = own ?? labelled;
    if (own && labelled) changes.add('link');
    if (item.type === 'embeddable') return createEmbed(item, url, changes);

    if (isBox(item) || item.type === 'text') {
      const addLink = (text: ParagraphElement) => (url ? (withLink(text, { url }) as ParagraphElement) : text);
      const measureLinked: Measure = (text, width) => measure(addLink(text), width);
      const element = isBox(item) ? createBox(item, label, measureLinked, changes) : createFreeText(item, measureLinked);
      return { ...element, text: addLink(element.text) };
    }

    if (url) changes.add('link');
    if (item.type === 'freedraw') return createInk(item, changes);
    if (item.type !== 'image') return null;
    const picture = await createPicture(item, pictures);
    if (!picture) changes.add('picture');
    if (picture && item.roundness) changes.add('square');
    return picture;
  };

  const isLabel = (item: Item) => item.type === 'text' && labels.get(item.containerId ?? '') === item;
  const visible = items.filter((item) => !isLabel(item));
  const isSketchy = isMostlySketchy(items);
  const sharedGroupIds = getSharedGroupIds(visible);
  const drawn: { item: Item; shape: PlaitElement | null }[] = [];
  for (const item of visible) drawn.push({ item, shape: await createShape(item) });
  const shapes = new Map(drawn.flatMap(({ item, shape }) => (shape ? [[item.id, shape]] : [])));

  const elements = drawn.flatMap(({ item, shape }) => {
    if (item.locked) changes.add('locked');
    const element = isLine(item) ? createLine(item, labels.get(item.id), shapes, changes) : shape;
    if (!element) return [];
    joinGroups(element, item.groupIds.filter((id) => sharedGroupIds.has(id)), groups);
    const frame = frames.get(item.frameId ?? '');
    return frame ? { ...element, frameId: frame.id } : element;
  });

  const isFrameBound = ({ startBinding, endBinding }: LineItem) =>
    [startBinding, endBinding].some((binding) => binding && frames.has(binding.elementId));
  changes.add('loose', items.filter((item) => isLine(item) && isFrameBound(item)).length);
  const diamonds = items.filter(({ type }) => type === 'diamond') as BoxItem[];
  const areSoft = isSketchy || isHanddrawn;
  changes.add(areSoft ? 'soft' : 'corner', diamonds.filter(({ roundness }) => Boolean(roundness) !== areSoft).length);
  changes.add('clipped', countClipped(elements, [...frames.values()]));
  changes.add('font', items.filter(losesFont).length);
  changes.add('broken', brokenCount + items.filter(isFrameItem).length - frames.size);
  changes.add('unknown', unknownCount);
  if (background && background !== 'transparent' && background !== '#ffffff') changes.add('background');
  return {
    elements: [...frames.values(), ...elements, ...groups.values()],
    changes: changes.list(),
    isSketchy,
  };
}
