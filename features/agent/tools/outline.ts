import { RectangleClient, getRectangleByAngle, type PlaitElement } from '@plait/core';
import { BasicShapes, PlaitDrawElement, type PlaitArrowLine } from '@plait/draw';
import { resolveLineEnds } from './connection-graph';

const DRAWING_GAP = 80;
const EDGE_SLACK = 4;

export interface Part {
  element: PlaitElement;
  rect: RectangleClient;
  inside?: Part;
  row?: Part;
  parts: Part[];
}

export interface Join {
  element: PlaitArrowLine;
  from: Part;
  to: Part;
}

export interface Drawing {
  rect: RectangleClient;
  parts: Part[];
  arrows: Join[];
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

function findBox(part: Part, parts: Part[]): Part | undefined {
  if (part.rect.width + part.rect.height === 0) return undefined;
  const under = parts.filter((other) => area(other.rect) > area(part.rect) && overlaps(other.rect, part.rect));
  return under
    .filter((box) => !box.element.angle && contains(RectangleClient.expand(box.rect, EDGE_SLACK), part.rect))
    .toSorted((a, b) => area(a.rect) - area(b.rect))
    .find((box) => under.every((other) => contains(box.rect, other.rect) || contains(other.rect, box.rect)));
}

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
  const partById = new Map(drawing.parts.map((part) => [part.element.id, part]));
  const arrows = drawing.parts.flatMap(({ element }): Join[] => {
    if (!PlaitDrawElement.isArrowLine(element)) return [];
    const { sourceId, targetId } = resolveLineEnds(element, elements);
    const [from, to] = [partById.get(sourceId ?? ''), partById.get(targetId ?? '')];
    return from && to ? [{ element, from, to }] : [];
  });
  const joining = new Set<PlaitElement>(arrows.map(({ element }) => element));
  const placed = drawing.parts.filter(({ element }) => !joining.has(element));

  for (const part of placed) part.inside = findBox(part, placed);
  for (const part of placed) part.parts = inReadingOrder(placed.filter(({ inside }) => inside === part));
  nameRows(
    placed,
    placed.filter(({ element, inside }) => !inside && element.shape === BasicShapes.text),
  );
  return {
    rect: drawing.rect,
    parts: inReadingOrder(placed.filter(({ inside }) => !inside)),
    arrows,
  };
}

export const rectOf = ({ points = [], angle = 0 }: PlaitElement) => getRectangleByAngle(RectangleClient.getRectangleByPoints(points), angle);

export function readOutline(elements: PlaitElement[]): Drawing[] {
  const rectById = new Map(elements.map((element) => [element.id, rectOf(element)]));
  const parts = elements.map((element) => {
    // Plait leaves an arrow's points behind when a box it is bound to moves.
    const ends = [element.source, element.target].flatMap((end) => rectById.get(end?.boundId) ?? []);
    return { element, rect: RectangleClient.getBoundingRectangle([rectById.get(element.id)!, ...ends]), parts: [] };
  });
  return inReadingOrder(gatherDrawings(parts)).map((drawing) => arrange(drawing, elements));
}

export function* walkParts(parts: Part[], depth = 0): Generator<{ part: Part; depth: number }> {
  for (const part of parts) {
    yield { part, depth };
    yield* walkParts(part.parts, depth + 1);
  }
}
