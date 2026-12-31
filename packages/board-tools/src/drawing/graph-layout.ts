import type { ElkExtendedEdge, ElkNode, LayoutOptions } from 'elkjs/lib/elk-api';
import type { Point } from '@plait/core';
import { getNearestPoint, type PlaitGeometry } from '@plait/draw';
import type { GraphBlock } from 'thinkix-dsl';
import type { Size } from './shapes';

export type RunElk = (graph: ElkNode) => Promise<ElkNode>;

export interface GraphBox {
  id: string;
  parentId?: string;
  size: Size;
  isDecision: boolean;
  column?: number;
}

export interface GraphArrow {
  from: string;
  to: string;
  labelSize?: Size;
  isBackwards?: boolean;
}

export interface Route {
  points: Point[];
  labelAt?: Point;
}

type Direction = GraphBlock['direction'];

const LABEL_ROOM: Size = { width: 24, height: 8 };
const MIN_STEP = 12;
export const GROUP_HEADER = 48;
export const GROUP_PADDING = 24;
const TITLE_MARGIN = 8;
export const GROUP_INSET = 16;

const NO_PADDING = '[top=0,left=0,bottom=0,right=0]';

const SPACING: LayoutOptions = {
  'elk.spacing.nodeNode': '36',
  'elk.spacing.edgeNode': '24',
  'elk.spacing.edgeEdge': '32',
  'elk.layered.spacing.nodeNodeBetweenLayers': '56',
  'elk.layered.spacing.edgeNodeBetweenLayers': '24',
  'elk.layered.spacing.edgeEdgeBetweenLayers': '16',
};

const ELK_OPTIONS: LayoutOptions = {
  'elk.algorithm': 'layered',
  'elk.edgeRouting': 'ORTHOGONAL',
  'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
  'elk.json.shapeCoords': 'ROOT',
  'elk.json.edgeCoords': 'ROOT',
  'elk.layered.considerModelOrder.strategy': 'PREFER_NODES',
  'elk.layered.cycleBreaking.strategy': 'MODEL_ORDER',
  'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
  'elk.spacing.componentComponent': '48',
  'elk.padding': NO_PADDING,
  ...SPACING,
};

const PACKING: LayoutOptions = { 'elk.algorithm': 'rectpacking', 'elk.aspectRatio': '4' };

export const toEvenSize = ({ width, height }: Size): Size => ({
  width: Math.ceil(width / 2) * 2,
  height: Math.ceil(height / 2) * 2,
});

function removeSmallSteps(points: Point[]): Point[] {
  for (let index = 1; index + 2 < points.length; index++) {
    const [before, from, to, after] = points.slice(index - 1, index + 3);
    const step = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (step >= MIN_STEP) continue;
    const axis = from[0] === to[0] ? 1 : 0;
    const slide = (point: Point, value: number): Point => (axis === 0 ? [value, point[1]] : [point[0], value]);
    if (index > 1) {
      return removeSmallSteps([...points.slice(0, index - 1), slide(before, to[axis]), ...points.slice(index + 2)]);
    }
    if (index + 3 < points.length) {
      return removeSmallSteps([...points.slice(0, index), slide(after, from[axis]), ...points.slice(index + 3)]);
    }
  }
  return points;
}

export function clearOfLines([[x1, y1], [x2, y2]]: [Point, Point], limit: number, routes: Point[][]): [Point, Point] {
  const width = x2 - x1;
  const crossings = routes
    .flatMap((points) => points.slice(1).map((to, index) => [points[index], to]))
    .filter(([from, to]) => from[0] === to[0] && Math.min(from[1], to[1]) < y2 && Math.max(from[1], to[1]) > y1)
    .map(([from]) => from[0])
    .sort((a, b) => a - b);
  let left = x1;
  for (const crossing of crossings) {
    if (crossing > left - TITLE_MARGIN && crossing < left + width) left = crossing + TITLE_MARGIN;
  }
  return left + width <= limit ? [[left, y1], [left + width, y2]] : [[x1, y1], [x2, y2]];
}

function reachOutline(element: PlaitGeometry, end: Point, before: Point): Point {
  const length = Math.hypot(end[0] - before[0], end[1] - before[1]);
  if (length === 0) return end;
  const step = [(end[0] - before[0]) / length, (end[1] - before[1]) / length];
  const [[left, top], [right, bottom]] = element.points;
  const limit = Math.max(right - left, bottom - top) / 2;
  for (let travelled = 0; travelled < limit; travelled++) {
    const point: Point = [end[0] + step[0] * travelled, end[1] + step[1] * travelled];
    const [x, y] = getNearestPoint(element, point);
    if (Math.hypot(x - point[0], y - point[1]) < 1) return step[1] === 0 ? [x, point[1]] : [point[0], y];
  }
  return end;
}

const SIDES = {
  NORTH: (lane: number) => ({ x: lane, y: 0 }),
  EAST: (lane: number) => ({ x: 1, y: lane }),
  SOUTH: (lane: number) => ({ x: lane, y: 1 }),
  WEST: (lane: number) => ({ x: 0, y: lane }),
};
type Side = keyof typeof SIDES;

const PORT_SIDES: Record<Direction, { entry: Side; exits: Side[] }> = {
  right: { entry: 'WEST', exits: ['EAST', 'SOUTH', 'NORTH'] },
  down: { entry: 'NORTH', exits: ['SOUTH', 'EAST', 'WEST'] },
};

const LANES = { along: 0.5, against: 0.75 };
type Lane = keyof typeof LANES;

const portId = (boxId: string, side: Side, lane: Lane) => `${boxId}/${side}/${lane}`;

function chooseSides(
  boxes: GraphBox[],
  arrows: GraphArrow[],
  direction: Direction,
): Map<GraphArrow, { source: Side; target: Side }> {
  const { entry, exits } = PORT_SIDES[direction];
  const arrowsFrom = Map.groupBy(arrows, ({ from }) => from);
  const countAhead = (id: string, seen: Set<string>): number => {
    if (seen.has(id)) return seen.size;
    seen.add(id);
    arrowsFrom.get(id)?.forEach(({ to }) => countAhead(to, seen));
    return seen.size;
  };

  const sides = new Map(arrows.map((arrow) => [arrow, { source: exits[0], target: entry }]));
  for (const { id, isDecision } of boxes) {
    if (!isDecision) continue;
    const ahead = ({ to }: GraphArrow) => countAhead(to, new Set([id]));
    const branches = [...(arrowsFrom.get(id) ?? [])].sort((a, b) => ahead(b) - ahead(a));
    branches.forEach((arrow, index) => (sides.get(arrow)!.source = exits[index % exits.length]));
  }
  return sides;
}

function toElkNode(
  box: GraphBox,
  childrenOf: Map<string | undefined, GraphBox[]>,
  direction: Direction,
  packing?: LayoutOptions,
): ElkNode {
  const children = childrenOf.get(box.id);
  if (!children) {
    const { width, height } = box.size;
    return {
      id: box.id,
      width,
      height,
      layoutOptions: { 'elk.portConstraints': 'FIXED_POS' },
      ports: Object.entries(SIDES).flatMap(([side, placeAt]) =>
        Object.entries(LANES).map(([lane, distance]) => {
          const { x, y } = placeAt(box.isDecision ? LANES.along : distance);
          return {
            id: portId(box.id, side as Side, lane as Lane),
            x: Math.round(width * x),
            y: Math.round(height * y),
            layoutOptions: { 'elk.port.side': side },
          };
        }),
      ),
    };
  }
  const header = box.size.height > 0 ? GROUP_HEADER : GROUP_PADDING;
  const headerWidth = box.size.width * (direction === 'down' ? 2 : 1) + GROUP_INSET * 3;
  const elkChildren = children.map((child) => toElkNode(child, childrenOf, direction, packing));
  const widestChild = Math.max(...elkChildren.map(({ width = 0 }) => width));
  // ELK ignores a minimum size on groups that arrows cross into.
  const side = Math.ceil(Math.max(GROUP_PADDING, (headerWidth - widestChild) / 2));
  return {
    id: box.id,
    children: elkChildren,
    layoutOptions: {
      ...SPACING,
      ...packing,
      'elk.padding': `[top=${header},left=${side},bottom=${GROUP_PADDING},right=${side}]`,
    },
  };
}

const columnId = (column: number) => `column/${column}`;

function toElkColumns(
  boxes: GraphBox[],
  toNode: (box: GraphBox) => ElkNode,
  packing?: LayoutOptions,
): Pick<ElkNode, 'layoutOptions'> & Required<Pick<ElkNode, 'children' | 'edges'>> {
  const columns = [...Map.groupBy(boxes, ({ column = 0 }) => column)].sort(([a], [b]) => a - b);
  if (columns.length < 2) return { children: boxes.map(toNode), edges: [], layoutOptions: packing };
  const children = columns.map(([column, inside]) => ({
    id: columnId(column),
    children: inside.map(toNode),
    layoutOptions: { ...SPACING, ...packing, 'elk.padding': NO_PADDING },
  }));
  const edges = children.slice(1).map(({ id }, index) => ({ id: `before/${id}`, sources: [children[index].id], targets: [id] }));
  return { children, edges };
}

const flattenElk = (node: ElkNode): ElkNode[] => [node, ...(node.children ?? []).flatMap(flattenElk)];

export async function layoutGraph(
  runElk: RunElk,
  boxes: GraphBox[],
  arrows: GraphArrow[],
  direction: Direction,
  placeAt: (size: Size) => Point,
) {
  const childrenOf = Map.groupBy(boxes, ({ parentId }) => parentId);
  const sides = chooseSides(boxes, arrows, direction);
  const endOf = (id: string, side: Side, lane: Lane) => (childrenOf.has(id) ? id : portId(id, side, lane));
  const edges = arrows.map((arrow, index): ElkExtendedEdge => {
    const { from, to, labelSize, isBackwards } = arrow;
    const { source, target } = sides.get(arrow)!;
    const [first, second, lane]: [string, string, Lane] = isBackwards ? [to, from, 'against'] : [from, to, 'along'];
    const room = labelSize && toEvenSize({
      width: labelSize.width + LABEL_ROOM.width,
      height: labelSize.height + LABEL_ROOM.height,
    });
    return {
      id: String(index),
      sources: [endOf(first, source, lane)],
      targets: [endOf(second, target, lane)],
      // ELK gives no place to a label without words.
      ...(room && { labels: [{ ...room, text: 'label', layoutOptions: { 'elk.edgeLabels.inline': 'true' } }] }),
    };
  });
  const packing = arrows.length === 0 ? PACKING : undefined;
  const toNode = (box: GraphBox) => toElkNode(box, childrenOf, direction, packing);
  const columns = toElkColumns(childrenOf.get(undefined) ?? [], toNode, packing);
  const graph = await runElk({
    id: '/',
    layoutOptions: { ...ELK_OPTIONS, 'elk.direction': direction === 'right' ? 'RIGHT' : 'DOWN', ...columns.layoutOptions },
    children: columns.children,
    edges: [...edges, ...columns.edges],
  });

  const { width = 0, height = 0 } = graph;
  const [left, top] = placeAt({ width, height });
  const rects = new Map(
    flattenElk(graph).map(({ id, x = 0, y = 0, width = 0, height = 0 }) => [
      id,
      { x: Math.round(left + x), y: Math.round(top + y), width, height },
    ]),
  );
  const routes = new Map<GraphArrow, Route>();
  for (const { id, sections = [], labels: [label] = [] } of graph.edges?.slice(0, arrows.length) ?? []) {
    if (sections.length === 0) continue;
    const [{ startPoint, bendPoints = [], endPoint }] = sections;
    const corners = [startPoint, ...bendPoints, endPoint];
    const arrow = arrows[Number(id)];
    if (arrow.isBackwards) corners.reverse();
    routes.set(arrow, {
      points: removeSmallSteps(corners.map(({ x, y }) => [Math.round(left + x), Math.round(top + y)])),
      ...(label && { labelAt: [left + label.x! + label.width! / 2, top + label.y! + label.height! / 2] }),
    });
  }
  return { rects, routes, width, height };
}

export function joinOutlines(points: Point[], source: PlaitGeometry, target: PlaitGeometry): Point[] {
  const last = points.length - 1;
  return [
    reachOutline(source, points[0], points[1]),
    ...points.slice(1, last),
    reachOutline(target, points[last], points[last - 1]),
  ];
}
