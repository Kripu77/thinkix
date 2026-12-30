import {
  getBoundingRectangleByElements,
  PlaitGroupElement,
  RectangleClient,
  Transforms,
  type PlaitBoard,
  type PlaitElement,
  type Point,
} from '@plait/core';
import { ArrowLineShape, BasicShapes, getArrowLinePoints, getArrowLineTextRectangle, type PlaitGeometry } from '@plait/draw';
import { attach, positionOnLine } from '@thinkix/mermaid-to-thinkix/elements';
import { getFrameRect, getMembers, getPointsAround, isFrame, updateElement, type Frame } from '@thinkix/plait-utils';
import type { CommandContext } from './commands/command';
import { GROUP_INSET, clearOfLines, joinOutlines, layoutGraph, toEvenSize } from './drawing/graph-layout';
import { contains, readOutline, rectOf, walkParts, type Join, type Part } from './outline';
import { getSafeInsertPosition, moveTo } from './placement';
import { getElementCategory, getElementText } from './serializer';

interface Box {
  part: Part;
  holdsBoxes: boolean;
  title?: Part;
  column?: number;
}

const MARK_GAP = 12;
const MATE_GAP = 40;
const NO_TITLE = { width: 0, height: 0 };

const idsIn = (part: Part) => [...walkParts([part])].map((inner) => inner.part.element.id);
const isText = ({ element }: Part) => getElementCategory(element) === 'text';

function nameOf(part: Part): string {
  const words = [...walkParts([part])].map((inner) => getElementText(inner.part.element).replace(/\s+/g, ' ').trim());
  return words.find(Boolean) ?? part.element.id;
}

function findDrawing(board: PlaitBoard, ids: string[]): { parts: Part[]; joins: Join[]; home?: Frame } {
  const named = ids.map((id) => {
    const element = board.children.find((candidate) => candidate.id === id);
    if (!element) throw new Error(`${id}: No such element`);
    return element;
  });
  const homeIds = new Set(named.map((element) => (isFrame(element) ? element.id : element.frameId)));
  if (homeIds.size > 1) throw new Error('these are not all in the same frame, so arrange one frame at a time');

  const items = board.children.filter((element) => !PlaitGroupElement.isGroup(element) && !isFrame(element));
  const boxIds = named.filter((element) => !isFrame(element)).map(({ id }) => id);
  const found = [...Map.groupBy(items, ({ frameId }) => frameId)]
    .filter(([frameId]) => ids.length === 0 || homeIds.has(frameId))
    .flatMap(([, together]) => readOutline(together))
    .filter(({ parts, arrows }) =>
      boxIds.length > 0 ? parts.flatMap(idsIn).some((id) => boxIds.includes(id)) : arrows.length > 0,
    );
  if (boxIds.length === 0 && found.length > 1) {
    const examples = found.map(({ parts }) => `${parts[0].element.id} “${nameOf(parts[0])}”`);
    throw new Error(`there is more than one diagram here, so name something in the one to arrange: ${examples.join(' or ')}`);
  }

  const parts = found.flatMap((drawing) => drawing.parts);
  const home = board.children.filter(isFrame).find(({ id }) => id === parts[0]?.element.frameId);
  return { parts, joins: found.flatMap(({ arrows }) => arrows), home };
}

function rankByFlow(joined: Set<Part>, joins: Join[]): (part: Part) => number {
  const sideways = joins.filter(({ from, to }) => !RectangleClient.isHitX(from.rect, to.rect));
  const downwards = joins.filter(({ from, to }) => !RectangleClient.isHitY(from.rect, to.rect));
  const [along, across] = sideways.length > downwards.length ? (['x', 'y'] as const) : (['y', 'x'] as const);
  const waiting = [...joined].sort((a, b) => a.rect[along] - b.rect[along] || a.rect[across] - b.rect[across]);
  const ordered: Part[] = [];
  while (waiting.length > 0) {
    const isLedTo = (box: Part) => joins.some(({ from, to }) => to === box && from !== box && waiting.includes(from));
    const next = Math.max(0, waiting.findIndex((box) => !isLedTo(box)));
    ordered.push(...waiting.splice(next, 1));
  }
  const rankOf = (part: Part): number =>
    Math.min(ordered.includes(part) ? ordered.indexOf(part) : ordered.length, ...part.parts.map(rankOf));
  return rankOf;
}

function readColumns(roots: Part[], columns: string[][]): Map<Part, number> {
  const columnOf = new Map<Part, number>();
  let latest = 0;
  for (const root of roots) {
    const ids = idsIn(root);
    const [column = latest, other] = columns.flatMap((named, index) => (named.some((id) => ids.includes(id)) ? [index] : []));
    if (other !== undefined) {
      throw new Error(`“${nameOf(root)}” (${root.element.id}) can only be in one place, with everything in it. Nothing was moved`);
    }
    columnOf.set(root, column);
    latest = column;
  }
  return columnOf;
}

function readDiagram(board: PlaitBoard, columns: string[][]) {
  const named = columns.flat();
  const { parts, joins, home } = findDrawing(board, named);
  const joined = new Set(joins.flatMap(({ from, to }) => [from, to]));
  const holdsJoined = (part: Part): boolean => part.parts.some((inner) => joined.has(inner) || holdsJoined(inner));
  const chosen = parts.filter(
    (part) => joined.has(part) || holdsJoined(part) || (!isText(part) && idsIn(part).some((id) => named.includes(id))),
  );
  if (chosen.length === 0) throw new Error('nothing here is joined by arrows, so name the boxes to arrange');

  const lines = joins.map(({ element }) => getArrowLinePoints(board, element));
  const bounds = RectangleClient.getBoundingRectangle([
    ...chosen.map(({ rect }) => rect),
    ...lines.map((points) => RectangleClient.getRectangleByPoints(points)),
  ]);
  const roots = parts.filter((part) => chosen.includes(part) || RectangleClient.isHit(part.rect, bounds));
  const headings = parts.filter((part) => isText(part) && !roots.includes(part) && part.rect.y < bounds.y);

  const rankOf = rankByFlow(joined, joins);
  const inFlow = (some: Part[]) => some.toSorted((a, b) => rankOf(a) - rankOf(b));
  const columnOf = readColumns(inFlow(roots), columns);
  const listBoxes = (part: Part): Box[] => {
    const column = columnOf.get(part);
    if (!holdsJoined(part)) return [{ part, holdsBoxes: false, column }];
    const [first, ...others] = part.parts;
    const title = isText(first) && !joined.has(first) ? first : undefined;
    return [{ part, holdsBoxes: true, title, column }, ...inFlow(title ? others : part.parts).flatMap(listBoxes)];
  };
  const boxes = [...columnOf.keys()].sort((a, b) => columnOf.get(a)! - columnOf.get(b)!).flatMap(listBoxes);

  const ends = lines.flatMap((points) => [points[0], points[points.length - 1]]);
  const isMark = ({ rect }: Part) =>
    ends.some(([x, y]) => RectangleClient.isHit(RectangleClient.expand(rect, MARK_GAP), { x, y, width: 0, height: 0 }));
  const misfit = boxes.find(
    ({ part, holdsBoxes }) =>
      !joined.has(part) && !holdsBoxes && (['line', 'mind'].includes(getElementCategory(part.element)) || isMark(part)),
  );
  if (misfit) {
    throw new Error(
      `only boxes joined by arrows can be arranged, not sequences, mind maps, or marks and loose lines like ${misfit.part.element.id}. Nothing was moved`,
    );
  }
  return { boxes, joins, headings, bounds, home };
}

function findTaken(board: PlaitBoard, elements: PlaitElement[], moving: Set<string>): RectangleClient[] {
  return elements
    .filter(({ id, source, target }) => ![id, source?.boundId, target?.boundId].some((itsId) => moving.has(itsId)))
    .filter((element) => !PlaitGroupElement.isGroup(element))
    .map((element) => getBoundingRectangleByElements(board, [element], true));
}

function growFrame(board: PlaitBoard, frame: Frame, moved: Map<string, unknown>): void {
  const members = getMembers(board.children, [frame]);
  // Until the board redraws, Plait measures an arrow by its old boxes.
  const rects = members.map((item) => (moved.has(item.id) ? rectOf(item) : getBoundingRectangleByElements(board, [item], true)));
  const held = RectangleClient.getBoundingRectangle(rects);
  if (contains(getFrameRect(frame), held)) return;

  const points = getPointsAround(held);
  const rect = RectangleClient.getRectangleByPoints(points);
  updateElement(board, frame.id, { points });
  const kept = new Set([frame, ...members].map(({ id }) => id));
  const isTaken = findTaken(board, board.children, kept).some((taken) => RectangleClient.isHit(taken, rect));
  if (isTaken) moveTo(board, { ...frame, points }, getSafeInsertPosition(board));
}

export async function arrange(
  { board, runElk, view }: Pick<CommandContext, 'board' | 'runElk' | 'view'>,
  direction: 'right' | 'down',
  columns: string[][],
): Promise<string[]> {
  const { boxes, joins, headings, bounds, home } = readDiagram(board, columns);
  const order = boxes.map(({ part }) => part);
  const arrows = joins.map(({ element, from, to }) => ({
    from: from.element.id,
    to: to.element.id,
    isBackwards: order.indexOf(to) < order.indexOf(from),
    ...(element.texts.length > 0 && { labelSize: getArrowLineTextRectangle(board, element, 0) }),
  }));
  const moving = new Set([...[...order, ...headings].flatMap(idsIn), ...joins.map(({ element }) => element.id)]);
  const neighbours = home ? getMembers(board.children, [home]) : board.children;
  let shift: Point = [0, 0];
  const { rects, routes } = await layoutGraph(
    runElk,
    boxes.map(({ part, title, holdsBoxes, column }) => ({
      id: part.element.id,
      parentId: part.inside?.element.id,
      size: holdsBoxes ? title?.rect ?? NO_TITLE : toEvenSize(part.rect),
      isDecision: part.element.shape === BasicShapes.diamond,
      column,
    })),
    arrows,
    direction,
    (size) => {
      const inPlace = { ...size, x: bounds.x, y: bounds.y };
      const taken = findTaken(board, neighbours, moving);
      const isTaken = taken.some((rect) => RectangleClient.isHit(rect, inPlace));
      if (isTaken && home) {
        return [Math.round(bounds.x), Math.round(Math.max(...taken.map(({ y, height }) => y + height)) + MATE_GAP)];
      }
      const [x, y] = isTaken ? getSafeInsertPosition(board) : [bounds.x, bounds.y];
      shift = [x - bounds.x, y - bounds.y];
      return [Math.round(x), Math.round(y)];
    },
  );

  const changes = new Map<string, Partial<PlaitElement>>();
  const move = (moved: Part, [x, y]: Point) => {
    for (const { part } of walkParts([moved])) {
      changes.set(part.element.id, { points: part.element.points?.map(([px, py]): Point => [px + x, py + y]) });
    }
  };
  const lines = [...routes.values()].map(({ points }) => points);
  for (const { part, title, holdsBoxes } of boxes) {
    const rect = rects.get(part.element.id)!;
    if (!holdsBoxes) {
      const [from, to] = [part.rect, rect].map(RectangleClient.getCenterPoint);
      move(part, [to[0] - from[0], to[1] - from[1]]);
      continue;
    }
    changes.set(part.element.id, { points: RectangleClient.getPoints(rect) });
    if (!title) continue;
    const corners = RectangleClient.getPoints({ ...title.rect, x: rect.x + GROUP_INSET, y: rect.y + GROUP_INSET - 2 });
    const [[x, y]] = clearOfLines(corners, rect.x + rect.width - GROUP_INSET, lines);
    move(title, [x - title.rect.x, y - title.rect.y]);
  }
  headings.forEach((heading) => move(heading, shift));

  joins.forEach(({ element, from, to }, index) => {
    const route = routes.get(arrows[index]);
    if (!route) return;
    const [source, target] = [from, to].map((end) => ({ ...end.element, ...changes.get(end.element.id) }) as PlaitGeometry);
    const points = joinOutlines(route.points, source, target);
    const [label, ...others] = element.texts;
    changes.set(element.id, {
      points,
      shape: ArrowLineShape.elbow,
      source: attach(source, points[0], element.source.marker),
      target: attach(target, points[points.length - 1], element.target.marker),
      ...(route.labelAt && { texts: [{ ...label, position: positionOnLine(points, route.labelAt) }, ...others] }),
    });
  });

  const before = board.children;
  before.forEach(({ id }, index) => {
    if (changes.has(id)) Transforms.setNode(board, changes.get(id)!, [index]);
  });
  if (home) growFrame(board, home, changes);
  view?.animate(board, before);
  const shown = board.children.filter(({ id }) => (home ? id === home.id : changes.has(id)));
  view?.focus(board, RectangleClient.getRectangleByPoints(shown.flatMap(({ points = [] }) => points)));
  const along = direction === 'right' ? 'x' : 'y';
  const placeOf = ({ element }: Part) => rects.get(element.id)![along];
  const placed = boxes.flatMap(({ part, holdsBoxes }) => (holdsBoxes ? [] : [part]));
  return placed.sort((a, b) => placeOf(a) - placeOf(b)).map(nameOf);
}
