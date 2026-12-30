import { PlaitGroupElement, RectangleClient, getRectangleByElements, type PlaitBoard, type PlaitElement } from '@plait/core';
import { PlaitDrawElement, isGeometryClosed, type PlaitArrowLine, type PlaitGeometry } from '@plait/draw';
import { getFrameRect, getMembers, isFrame, sortFrames, type Frame } from '@thinkix/plait-utils';
import { isStickyNote } from '@thinkix/board-tools/elements/sticky-note';

export const GROUND = 'ground';
// Strokes and shadows reach past an element's own box.
const SPILL = 40;

export interface Floor {
  id: string;
  frame?: Frame;
  level: number;
  items: PlaitElement[];
  blocks: PlaitGeometry[];
  content: RectangleClient;
  area: RectangleClient;
}

export interface Bridge {
  arrow: PlaitArrowLine;
  from: string;
  to: string;
}

const NOTHING: RectangleClient = { x: 0, y: 0, width: 0, height: 0 };

const getBounds = (rects: RectangleClient[]) =>
  rects.length > 0 ? RectangleClient.getBoundingRectangle(rects) : NOTHING;

const getArea = ({ width, height }: RectangleClient) => width * height;

function overlaps(a: RectangleClient, b: RectangleClient): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

function holdsCenter(outer: RectangleClient, inner: RectangleClient): boolean {
  const [x, y] = RectangleClient.getCenterPoint(inner);
  return x > outer.x && x < outer.x + outer.width && y > outer.y && y < outer.y + outer.height;
}

function getLevels(frames: readonly Frame[]): Map<string, number> {
  const levels = new Map<string, number>();
  const placed: { rect: RectangleClient; level: number }[] = [];
  const largestFirst = frames
    .map((frame) => ({ id: frame.id, rect: getFrameRect(frame) }))
    .sort((a, b) => getArea(b.rect) - getArea(a.rect));
  for (const { id, rect } of largestFirst) {
    const below = placed.filter((other) => overlaps(other.rect, rect)).map(({ level }) => level);
    const level = Math.max(0, ...below) + 1;
    placed.push({ rect, level });
    levels.set(id, level);
  }
  return levels;
}

function findBridges(items: readonly PlaitElement[], getFloorId: (item?: PlaitElement) => string): Bridge[] {
  const itemsById = new Map(items.map((item) => [item.id, item]));
  return items.filter(PlaitDrawElement.isArrowLine).flatMap((arrow) => {
    const [from, to] = [arrow.source, arrow.target].map(({ boundId }) =>
      getFloorId((boundId && itemsById.get(boundId)) || arrow),
    );
    return from === to ? [] : { arrow, from, to };
  });
}

function findBlocks(items: readonly PlaitElement[], rects: ReadonlyMap<string, RectangleClient>): PlaitGeometry[] {
  const solids = items.filter((item) => !PlaitDrawElement.isArrowLine(item));
  const holdsAnother = (item: PlaitElement) => {
    const rect = rects.get(item.id)!;
    return solids.some((other) => {
      const inner = rects.get(other.id)!;
      return other !== item && getArea(inner) < getArea(rect) && holdsCenter(rect, inner);
    });
  };
  return items
    .filter((item) => PlaitDrawElement.isGeometry(item))
    .filter((item) => !PlaitDrawElement.isText(item) && isGeometryClosed(item) && !isStickyNote(item))
    .filter((item) => !holdsAnother(item));
}

export function getFloors(board: PlaitBoard, view: RectangleClient): { floors: Floor[]; bridges: Bridge[] } {
  const items = board.children.filter((item) => !PlaitGroupElement.isGroup(item));
  const frames = sortFrames(items);
  const levels = getLevels(frames);
  const getFloorId = (item?: PlaitElement) => (levels.has(item?.frameId) ? item?.frameId : GROUND);
  const bridges = findBridges(items, getFloorId);
  const inTheAir = new Set<PlaitElement>(bridges.map(({ arrow }) => arrow));
  const onFloors = items.filter((item) => !inTheAir.has(item));
  const rects = new Map(onFloors.map((item) => [item.id, getRectangleByElements(board, [item], true)]));

  const createFloor = (id: string, floorItems: PlaitElement[], frame?: Frame, around: RectangleClient[] = []): Floor => {
    const inside = floorItems.map((item) => rects.get(item.id)!);
    return {
      id,
      frame,
      level: levels.get(id) ?? 0,
      items: floorItems,
      blocks: findBlocks(floorItems, rects),
      content: getBounds(inside),
      area: RectangleClient.inflate(getBounds([...inside, ...around]), SPILL),
    };
  };
  const loose = onFloors.filter((item) => !isFrame(item) && getFloorId(item) === GROUND);
  return {
    floors: [
      createFloor(GROUND, loose, undefined, [view, ...rects.values()]),
      ...frames.map((frame) => createFloor(frame.id, [frame, ...getMembers(onFloors, [frame])], frame)),
    ],
    bridges,
  };
}
