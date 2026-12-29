import { RectangleClient, getRectangleByAngle, type PlaitElement } from '@plait/core';
import { BasicShapes } from '@plait/draw';
import { resolveLineEnds } from './connection-graph';

// Parts of one drawing sit closer than this, and separate drawings are placed further apart.
const DRAWING_GAP = 80;

export interface Part {
  element: PlaitElement;
  rect: RectangleClient;
  /** The smallest box that holds all of it. */
  inside?: Part;
  /** The loose label that names the row it is lined up in. */
  row?: Part;
  parts: Part[];
}

/** What sits together on the board: boxes with what they hold, then the arrows that join them. */
export interface Drawing {
  rect: RectangleClient;
  parts: Part[];
  arrows: PlaitElement[];
}

const right = ({ x, width }: RectangleClient) => x + width;
const bottom = ({ y, height }: RectangleClient) => y + height;
const area = ({ width, height }: RectangleClient) => width * height;

export function contains(outer: RectangleClient, inner: RectangleClient): boolean {
  return inner.x >= outer.x && inner.y >= outer.y && right(inner) <= right(outer) && bottom(inner) <= bottom(outer);
}

function overlaps(a: RectangleClient, b: RectangleClient): boolean {
  return a.x < right(b) && b.x < right(a) && a.y < bottom(b) && b.y < bottom(a);
}

function isNear(a: RectangleClient, b: RectangleClient): boolean {
  return RectangleClient.isHit(RectangleClient.expand(a, DRAWING_GAP), b);
}

function inReadingOrder<Item extends { rect: RectangleClient }>(items: Item[]): Item[] {
  const rows: Item[][] = [];
  for (const item of items.toSorted((a, b) => a.rect.y - b.rect.y)) {
    const row = rows.at(-1);
    if (row && item.rect.y < row[0].rect.y + row[0].rect.height / 2) row.push(item);
    else rows.push([item]);
  }
  return rows.flatMap((row) => row.toSorted((a, b) => a.rect.x - b.rect.x));
}

function gatherDrawings(parts: Part[]): Drawing[] {
  let drawings: Drawing[] = [];
  for (const part of parts) {
    let drawing: Drawing = { rect: part.rect, parts: [part], arrows: [] };
    let near = drawings.filter(({ rect }) => isNear(rect, drawing.rect));
    while (near.length > 0) {
      const merged = [...near, drawing];
      drawings = drawings.filter((other) => !near.includes(other));
      drawing = {
        rect: RectangleClient.getBoundingRectangle(merged.map(({ rect }) => rect)),
        parts: merged.flatMap((other) => other.parts),
        arrows: [],
      };
      near = drawings.filter(({ rect }) => isNear(rect, drawing.rect));
    }
    drawings.push(drawing);
  }
  return drawings;
}

// Only what is wholly inside a box is in it, and not when it also lies on a box beside that one.
function findBox(part: Part, parts: Part[]): Part | undefined {
  // A point has no size to be inside with, and a turned box does not cover its own rectangle.
  if (part.rect.width + part.rect.height === 0) return undefined;
  const under = parts.filter((other) => area(other.rect) > area(part.rect) && overlaps(other.rect, part.rect));
  return under
    .filter((box) => !box.element.angle && contains(box.rect, part.rect))
    .toSorted((a, b) => area(a.rect) - area(b.rect))
    .find((box) => under.every((other) => contains(box.rect, other.rect) || contains(other.rect, box.rect)));
}

// A row is two or more things lined up along the top, level with one loose label on their left.
function nameRows(placed: Part[], labels: Part[]): void {
  const isLevel = ({ rect }: Part, part: Part) =>
    right(rect) <= part.rect.x && rect.y >= part.rect.y && bottom(rect) <= bottom(part.rect);
  const named = placed.flatMap((part) => {
    const level = labels.includes(part) ? [] : labels.filter((label) => isLevel(label, part));
    return level.length === 1 ? [{ part, label: level[0] }] : [];
  });
  const lines = Map.groupBy(named, ({ part, label }) => `${label.element.id} ${part.rect.y}`);
  for (const lined of lines.values()) {
    if (lined.length > 1) lined.forEach(({ part, label }) => (part.row = label));
  }
}

function arrange(drawing: Drawing, elements: PlaitElement[]): Drawing {
  const joins = ({ element }: Part) => {
    if (element.type !== 'arrow-line') return false;
    const { sourceId, targetId } = resolveLineEnds(element, elements);
    return sourceId && targetId;
  };
  const arrows = drawing.parts.filter(joins);
  const placed = drawing.parts.filter((part) => !arrows.includes(part));

  for (const part of placed) part.inside = findBox(part, placed);
  for (const part of placed) part.parts = inReadingOrder(placed.filter(({ inside }) => inside === part));
  nameRows(
    placed,
    placed.filter(({ element, inside }) => !inside && element.shape === BasicShapes.text),
  );
  return {
    rect: drawing.rect,
    parts: inReadingOrder(placed.filter(({ inside }) => !inside)),
    arrows: arrows.map(({ element }) => element),
  };
}

export function readOutline(elements: PlaitElement[]): Drawing[] {
  const parts = elements.map((element) => ({
    element,
    rect: getRectangleByAngle(RectangleClient.getRectangleByPoints(element.points ?? []), element.angle ?? 0),
    parts: [],
  }));
  return inReadingOrder(gatherDrawings(parts)).map((drawing) => arrange(drawing, elements));
}

export function* walkParts(parts: Part[], depth = 0): Generator<{ part: Part; depth: number }> {
  for (const part of parts) {
    yield { part, depth };
    yield* walkParts(part.parts, depth + 1);
  }
}
