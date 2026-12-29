import type { ElkExtendedEdge, ElkNode, LayoutOptions } from 'elkjs/lib/elk-api';
import type { PlaitBoard, PlaitElement, Point, RectangleClient } from '@plait/core';
import { Alignment, DEFAULT_FONT_FAMILY, StrokeStyle, measureElement, type CustomText } from '@plait/common';
import {
  ArrowLineMarkerType,
  ArrowLineShape,
  BasicShapes,
  FlowchartSymbols,
  createGeometryElement,
  getNearestPoint,
  type GeometryShapes,
  type PlaitGeometry,
} from '@plait/draw';
import { FILLS, HAIRLINE, attach, line, positionOnLine, richText, shape } from '@thinkix/mermaid-to-thinkix/elements';
import type { Block, FlowEdge, FlowNode, GraphBlock, NodeShape, Topic } from 'thinkix-dsl';
import { createRootTopic, createTopic } from '@thinkix/plait-utils';
import { createStickyNoteElement, estimateStickySize, loadBoardFonts } from '@/features/board/utils';
import type { StickyColorName } from '@/shared/constants';
import { runElk } from './elk';
import { getIconLeaves } from './icons';

export interface PlacedElement {
  /** Names the same thing in every layout of one drawing, so it can be moved instead of redrawn. */
  key: string;
  element: PlaitElement;
  parentKey?: string;
  isBackground?: boolean;
  /** A box no arrow has reached yet, which will still move a lot. */
  isLoose?: boolean;
}

interface PlacedBlock {
  placed: PlacedElement[];
  height: number;
}

interface Size {
  width: number;
  height: number;
}

type CreateElement = (key: string, element: PlaitElement) => PlaitElement;

const FONT_SIZE = 14;
const TITLE_FONT_SIZE = 22;
const LABEL_FONT_SIZE = 12;
const LABEL_ROOM: Size = { width: 24, height: 8 };
const MIN_STEP = 12;
const MAX_TEXT_WIDTH = 200;
const MAX_TITLE_WIDTH = 720;
const INDENT = '\u2002';
const PADDING: Size = { width: 40, height: 24 };
// The least Plait keeps free around the text of a box, both sides together.
const TEXT_INSET = 8;
const MIN_SIZE: Size = { width: 88, height: 44 };
const BLOCK_GAP = 64;
const TITLE_GAP = 28;
const GROUP_HEADER = 48;
const GROUP_INSET = 16;
const GROUP_PADDING = 24;
const TITLE_MARGIN = 8;
const ACTOR_GAP = 64;
const MESSAGE_GAP = 52;
const SELF_MESSAGE: Size = { width: 48, height: 26 };
const TOPIC_HEIGHT = 58;
const NOTE_GAP = 32;
const NOTES_PER_ROW = 4;

const CONNECTOR = '#64748b';
// Softer than the words above it, on any theme.
const DETAIL_COLOR = 'color-mix(in srgb, currentColor 65%, transparent)';
const NODE_STROKE = '#94a3b8';
const GROUP_STYLE = { fill: 'rgba(100, 116, 139, 0.07)', strokeColor: 'rgba(100, 116, 139, 0.45)', strokeWidth: HAIRLINE };

// Translucent, so one drawing suits every board theme.
const TINTS: Record<StickyColorName, { fill: string; strokeColor: string }> = {
  yellow: { fill: 'rgba(234, 179, 8, 0.16)', strokeColor: '#ca8a04' },
  blue: { fill: 'rgba(59, 130, 246, 0.14)', strokeColor: '#3b82f6' },
  green: { fill: 'rgba(16, 185, 129, 0.14)', strokeColor: '#10b981' },
  pink: { fill: 'rgba(236, 72, 153, 0.13)', strokeColor: '#ec4899' },
  purple: { fill: 'rgba(139, 92, 246, 0.15)', strokeColor: '#8b5cf6' },
  orange: { fill: 'rgba(249, 115, 22, 0.14)', strokeColor: '#f97316' },
};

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
  // Keeps the order things were written in, so the drawing stays put while it grows.
  'elk.layered.considerModelOrder.strategy': 'PREFER_NODES',
  'elk.layered.cycleBreaking.strategy': 'MODEL_ORDER',
  'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
  'elk.spacing.componentComponent': '48',
  'elk.padding': '[top=0,left=0,bottom=0,right=0]',
  ...SPACING,
};

const SHAPES: Record<NodeShape, { kind: GeometryShapes; textWidth?: number; grow?: Partial<Size>; scale?: Size }> = {
  box: { kind: BasicShapes.roundRectangle },
  pill: { kind: FlowchartSymbols.terminal, grow: { width: 16 } },
  oval: { kind: BasicShapes.ellipse, scale: { width: 1.25, height: 1.35 } },
  diamond: { kind: BasicShapes.diamond, textWidth: 136, grow: { width: -20, height: -8 }, scale: { width: 2, height: 2 } },
  database: { kind: FlowchartSymbols.database, grow: { height: 28 } },
  document: { kind: FlowchartSymbols.document, grow: { height: 16 } },
  cloud: { kind: BasicShapes.cloud, scale: { width: 1.4, height: 1.7 } },
  hexagon: { kind: FlowchartSymbols.preparation, grow: { width: 32 } },
};

function measure(board: PlaitBoard, leaves: CustomText[], fontSize = FONT_SIZE, maxWidth?: number): Size {
  return measureElement(board, richText(leaves), { fontSize, fontFamily: DEFAULT_FONT_FAMILY }, maxWidth);
}

// Middles have to land on whole pixels, or an arrow between two of them needs a tiny step.
const toEvenSize = ({ width, height }: Size): Size => ({
  width: Math.ceil(width / 2) * 2,
  height: Math.ceil(height / 2) * 2,
});

function getLeaves({ label, detail, icon, fields }: FlowNode): CustomText[] {
  const icons = getIconLeaves(icon);
  const small = detail ? [{ text: `\n${fields.length > 0 ? INDENT : ''}${detail}`, 'font-size': String(LABEL_FONT_SIZE), color: DETAIL_COLOR }] : [];
  if (fields.length === 0) return [...icons, { text: label, bold: Boolean(detail) }, ...small];
  const rows = fields.map((field) => `\n${INDENT}${field}`);
  return [{ text: INDENT }, ...icons, { text: label, bold: true }, ...small, { text: rows.join('') }];
}

const getGroupTitle = ({ label, icon }: FlowNode): CustomText[] => [...getIconLeaves(icon), { text: label, bold: true }];

// A list of fields needs straight sides, whatever shape was asked for.
const getShape = ({ shape: name, fields }: FlowNode) => SHAPES[fields.length > 0 ? 'box' : name];

/** A wrapped word can fit back on its line once the box has padding, so grow until the lines settle. */
function measureInBox(board: PlaitBoard, leaves: CustomText[], maxWidth: number, padding: number): Size {
  const text = measure(board, leaves, FONT_SIZE, maxWidth);
  const room = Math.ceil(text.width) + padding - TEXT_INSET;
  const settled = measure(board, leaves, FONT_SIZE, room);
  return settled.width > text.width ? measureInBox(board, leaves, room, padding) : text;
}

function getNodeSize(board: PlaitBoard, node: FlowNode): Size {
  const { textWidth = MAX_TEXT_WIDTH, grow, scale = { width: 1, height: 1 } } = getShape(node);
  const padding = PADDING.width + (grow?.width ?? 0);
  const text = measureInBox(board, getLeaves(node), textWidth, padding);
  const width = (text.width + padding) * scale.width;
  const height = (text.height + PADDING.height + (grow?.height ?? 0)) * scale.height;
  return toEvenSize({ width: Math.max(width, MIN_SIZE.width), height: Math.max(height, MIN_SIZE.height) });
}

function drawText(board: PlaitBoard, leaves: CustomText[], [x, y]: Point, fontSize: number): PlaitGeometry {
  const { width, height } = measure(board, leaves, fontSize, MAX_TITLE_WIDTH);
  const element = createGeometryElement(
    BasicShapes.text,
    [[x, y], [x + Math.ceil(width) + TEXT_INSET, y + height]],
    richText(leaves, Alignment.left),
  );
  // Plait wraps text that sizes itself at 476px, whatever width it was given.
  return { ...element, autoSize: false } as PlaitGeometry;
}

function drawNode(node: FlowNode, rect: RectangleClient): PlaitGeometry {
  const style = node.color ? TINTS[node.color] : { fill: FILLS.surface, strokeColor: NODE_STROKE };
  const element = shape(
    getShape(node).kind,
    rect,
    style,
    { rect, leaves: getLeaves(node) },
  );
  if (node.fields.length > 0) element.text!.align = Alignment.left;
  return element;
}

const getLabelLeaves = (text: string) => [{ text, 'font-size': String(LABEL_FONT_SIZE) }];

const measureLabel = (board: PlaitBoard, text: string) =>
  measure(board, getLabelLeaves(text), LABEL_FONT_SIZE, MAX_TEXT_WIDTH);

function drawEdge(edge: FlowEdge, points: Point[], ends: (PlaitGeometry | undefined)[], labelAt?: Point): PlaitElement {
  const marker = (isShown: boolean) => (isShown ? ArrowLineMarkerType.arrow : ArrowLineMarkerType.none);
  return line(points, {
    strokeColor: CONNECTOR,
    source: attach(ends[0], points[0], marker(edge.hasStartArrow)),
    target: attach(ends[1], points[points.length - 1], marker(edge.hasEndArrow)),
    texts: labelAt ? [{ text: richText(getLabelLeaves(edge.label)), position: positionOnLine(points, labelAt) }] : [],
    ...(edge.isDashed && { strokeStyle: StrokeStyle.dashed }),
  });
}

/** Slides a stretch that is free to move over to the one after it, when only a tiny step keeps them apart. */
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

/** Moves a group's title along its header, past any arrow that comes in from above. */
function clearOfLines([[x1, y1], [x2, y2]]: [Point, Point], limit: number, routes: Iterable<Point[]>): [Point, Point] {
  const width = x2 - x1;
  const crossings = [...routes]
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

/** ELK sees every shape as a rectangle, so carry on in the same direction until the real outline. */
function reachOutline(element: PlaitGeometry, end: Point, before: Point): Point {
  const length = Math.hypot(end[0] - before[0], end[1] - before[1]);
  if (length === 0) return end;
  const step = [(end[0] - before[0]) / length, (end[1] - before[1]) / length];
  const [[left, top], [right, bottom]] = element.points;
  const limit = Math.max(right - left, bottom - top) / 2;
  for (let travelled = 0; travelled < limit; travelled++) {
    const point: Point = [end[0] + step[0] * travelled, end[1] + step[1] * travelled];
    const [x, y] = getNearestPoint(element, point);
    if (Math.hypot(x - point[0], y - point[1]) < 1) return point;
  }
  return end;
}

const SIDES = {
  NORTH: { x: 0.5, y: 0 },
  EAST: { x: 1, y: 0.5 },
  SOUTH: { x: 0.5, y: 1 },
  WEST: { x: 0, y: 0.5 },
};
type Side = keyof typeof SIDES;

const PORT_SIDES: Record<GraphBlock['direction'], { entry: Side; exits: Side[] }> = {
  right: { entry: 'WEST', exits: ['EAST', 'SOUTH', 'NORTH'] },
  down: { entry: 'NORTH', exits: ['SOUTH', 'EAST', 'WEST'] },
};

const portId = (nodeId: string, side: Side) => `${nodeId}/${side}`;

/** Arrows meet a box at the middle of a side. Each branch of a decision gets its own side, the longest straight ahead. */
function chooseSides({ nodes, edges, direction }: GraphBlock): Map<FlowEdge, { source: Side; target: Side }> {
  const { entry, exits } = PORT_SIDES[direction];
  const edgesFrom = Map.groupBy(edges, ({ from }) => from);
  const countAhead = (id: string, seen: Set<string>): number => {
    if (seen.has(id)) return seen.size;
    seen.add(id);
    edgesFrom.get(id)?.forEach(({ to }) => countAhead(to, seen));
    return seen.size;
  };

  const sides = new Map(edges.map((edge) => [edge, { source: exits[0], target: entry }]));
  for (const node of nodes.values()) {
    if (getShape(node) !== SHAPES.diamond) continue;
    const ahead = ({ to }: FlowEdge) => countAhead(to, new Set([node.id]));
    const branches = [...(edgesFrom.get(node.id) ?? [])].sort((a, b) => ahead(b) - ahead(a));
    branches.forEach((edge, index) => (sides.get(edge)!.source = exits[index % exits.length]));
  }
  return sides;
}

function toElkNode(
  board: PlaitBoard,
  node: FlowNode,
  childrenOf: Map<string | undefined, FlowNode[]>,
  direction: GraphBlock['direction'],
): ElkNode {
  const children = childrenOf.get(node.id);
  if (!children) {
    const { width, height } = getNodeSize(board, node);
    return {
      id: node.id,
      width,
      height,
      layoutOptions: { 'elk.portConstraints': 'FIXED_POS' },
      ports: Object.entries(SIDES).map(([side, { x, y }]) => ({
        id: portId(node.id, side as Side),
        x: width * x,
        y: height * y,
        layoutOptions: { 'elk.port.side': side },
      })),
    };
  }
  const title = measure(board, getGroupTitle(node));
  // An arrow from above needs room next to the title.
  const headerWidth = title.width * (direction === 'down' ? 2 : 1) + GROUP_INSET * 3;
  const elkChildren = children.map((child) => toElkNode(board, child, childrenOf, direction));
  const widestChild = Math.max(...elkChildren.map(({ width = 0 }) => width));
  // ELK ignores a minimum size on groups that arrows cross into.
  const side = Math.ceil(Math.max(GROUP_PADDING, (headerWidth - widestChild) / 2));
  return {
    id: node.id,
    children: elkChildren,
    layoutOptions: {
      ...SPACING,
      'elk.padding': `[top=${GROUP_HEADER},left=${side},bottom=${GROUP_PADDING},right=${side}]`,
    },
  };
}

function toElkEdge(
  board: PlaitBoard,
  edge: FlowEdge,
  index: number,
  childrenOf: Map<string | undefined, FlowNode[]>,
  sides: { source: Side; target: Side },
): ElkExtendedEdge {
  const label = edge.label && measureLabel(board, edge.label);
  const labelSize = label && toEvenSize({ width: label.width + LABEL_ROOM.width, height: label.height + LABEL_ROOM.height });
  return {
    id: String(index),
    sources: [childrenOf.has(edge.from) ? edge.from : portId(edge.from, sides.source)],
    targets: [childrenOf.has(edge.to) ? edge.to : portId(edge.to, sides.target)],
    ...(labelSize && { labels: [{ text: edge.label, ...labelSize, layoutOptions: { 'elk.edgeLabels.inline': 'true' } }] }),
  };
}

const flattenElk = (node: ElkNode): ElkNode[] => [node, ...(node.children ?? []).flatMap(flattenElk)];

async function layoutFlow(
  board: PlaitBoard,
  block: GraphBlock,
  [left, top]: Point,
  create: CreateElement,
): Promise<PlacedBlock> {
  const nodes = [...block.nodes.values()];
  const childrenOf = Map.groupBy(nodes, ({ parentId }) => parentId);
  const sides = chooseSides(block);
  const graph = await runElk({
    id: '/',
    layoutOptions: { ...ELK_OPTIONS, 'elk.direction': block.direction === 'right' ? 'RIGHT' : 'DOWN' },
    children: (childrenOf.get(undefined) ?? []).map((node) => toElkNode(board, node, childrenOf, block.direction)),
    edges: block.edges.map((edge, index) => toElkEdge(board, edge, index, childrenOf, sides.get(edge)!)),
  });

  const boxes = new Map(flattenElk(graph).map((node) => [node.id, node]));
  const rectOf = (id: string): RectangleClient => {
    const { x = 0, y = 0, width = 0, height = 0 } = boxes.get(id)!;
    return { x: Math.round(left + x), y: Math.round(top + y), width, height };
  };

  const routes = new Map(
    (graph.edges ?? []).flatMap((routed) =>
      (routed.sections ?? []).slice(0, 1).map(({ startPoint, bendPoints = [], endPoint }) => {
        const route = [startPoint, ...bendPoints, endPoint];
        return [routed, removeSmallSteps(route.map(({ x, y }) => [Math.round(left + x), Math.round(top + y)]))];
      }),
    ),
  );

  const connected = new Set(block.edges.flatMap(({ from, to }) => [from, to]));
  const drawn = new Map<string, PlaitGeometry>();
  const placed: PlacedElement[] = [];

  const placeGroup = (group: FlowNode) => {
    if (drawn.has(group.id)) return;
    if (group.parentId) placeGroup(block.nodes.get(group.parentId)!);
    const rect = rectOf(group.id);
    const frameKey = `${group.id}/frame`;
    const titleKey = `${group.id}/title`;
    const style = group.color ? { ...GROUP_STYLE, strokeColor: TINTS[group.color].strokeColor } : GROUP_STYLE;
    const frame = create(frameKey, shape(BasicShapes.roundRectangle, rect, style));
    const title = drawText(board, getGroupTitle(group), [rect.x + GROUP_INSET, rect.y + GROUP_INSET - 2], FONT_SIZE);
    title.points = clearOfLines(title.points, rect.x + rect.width - GROUP_INSET, routes.values());
    drawn.set(group.id, frame as PlaitGeometry);
    placed.push(
      { key: frameKey, element: frame, isBackground: true },
      { key: titleKey, element: create(titleKey, title), isBackground: true },
    );
  };

  const pendingEdges = new Set(graph.edges ?? []);
  const placeReadyEdges = () => {
    for (const routed of pendingEdges) {
      const edge = block.edges[Number(routed.id)];
      const ends = [drawn.get(edge.from), drawn.get(edge.to)];
      const points = routes.get(routed);
      if (!ends[0] || !ends[1] || !points) continue;

      const last = points.length - 1;
      const first = reachOutline(ends[0], points[0], points[1]);
      points[last] = reachOutline(ends[1], points[last], points[last - 1]);
      points[0] = first;
      const [label] = routed.labels ?? [];
      const labelAt: Point | undefined = label && [
        left + label.x! + label.width! / 2,
        top + label.y! + label.height! / 2,
      ];
      const key = `edge/${routed.id}`;
      placed.push({ key, element: create(key, { ...drawEdge(edge, points, ends, labelAt), shape: ArrowLineShape.elbow }) });
      pendingEdges.delete(routed);
    }
  };

  const along = block.direction === 'right' ? 'x' : 'y';
  const inReadingOrder = nodes
    .map((node) => ({ node, rect: rectOf(node.id) }))
    .sort((a, b) => a.rect[along] - b.rect[along] || a.rect.x + a.rect.y - b.rect.x - b.rect.y);
  for (const { node, rect } of inReadingOrder) {
    if (node.isGroup) {
      if (!childrenOf.has(node.id)) placeGroup(node);
    } else {
      if (node.parentId) placeGroup(block.nodes.get(node.parentId)!);
      const element = create(node.id, drawNode(node, rect)) as PlaitGeometry;
      drawn.set(node.id, element);
      placed.push({ key: node.id, element, isLoose: !connected.has(node.id) });
    }
    placeReadyEdges();
  }

  return { placed, height: graph.height ?? 0 };
}

function layoutSequence(board: PlaitBoard, block: GraphBlock, [left, top]: Point, create: CreateElement): PlacedBlock {
  const actors = [...block.nodes.values()].map((node) => ({ node, size: getNodeSize(board, node), x: 0 }));
  const indexOf = new Map(actors.map(({ node }, index) => [node.id, index]));
  const messages = block.edges.map((edge) => ({
    edge,
    from: indexOf.get(edge.from)!,
    to: indexOf.get(edge.to)!,
    label: edge.label ? measureLabel(board, edge.label) : { width: 0, height: 0 },
  }));

  actors.forEach((actor, index) => {
    const previous = actors[index - 1];
    actor.x = previous ? previous.x + (previous.size.width + actor.size.width) / 2 + ACTOR_GAP : actor.size.width / 2;
    for (const { from, to, label } of messages) {
      const start = Math.min(from, to);
      if (Math.max(from, to) === index && start < index) {
        actor.x = Math.max(actor.x, actors[start].x + label.width + ACTOR_GAP);
      }
      if (from === to && from === index - 1) {
        actor.x = Math.max(actor.x, previous.x + SELF_MESSAGE.width + label.width / 2 + ACTOR_GAP);
      }
    }
  });

  const headHeight = Math.max(MIN_SIZE.height, ...actors.map(({ size }) => size.height));
  let bottom = top + headHeight;
  const arrows = messages.map(({ edge, from, to, label }, index): PlacedElement => {
    const isSelf = from === to;
    const y = bottom + Math.max(MESSAGE_GAP, label.height + 24);
    const [x1, x2] = [left + actors[from].x, left + actors[to].x];
    const loopX = x1 + SELF_MESSAGE.width;
    const points: Point[] = isSelf
      ? [[x1, y], [loopX, y], [loopX, y + SELF_MESSAGE.height], [x1, y + SELF_MESSAGE.height]]
      : [[x1, y], [x2, y]];
    bottom = points[points.length - 1][1];
    const key = `edge/${index}`;
    const labelAt: Point = isSelf ? [loopX, y + SELF_MESSAGE.height / 2] : [(x1 + x2) / 2, y];
    const element = drawEdge(edge, points, [], edge.label ? labelAt : undefined);
    return { key, element: create(key, element) };
  });
  bottom += MESSAGE_GAP / 2;

  const heads = actors.flatMap(({ node, size, x }): PlacedElement[] => {
    const rect = { x: left + x - size.width / 2, y: top, width: size.width, height: headHeight };
    const lifeline = line([[left + x, top + headHeight], [left + x, bottom]], {
      strokeColor: NODE_STROKE,
      strokeWidth: HAIRLINE,
      strokeStyle: StrokeStyle.dashed,
    });
    const lifelineKey = `${node.id}/lifeline`;
    return [
      { key: lifelineKey, element: create(lifelineKey, lifeline), isBackground: true },
      { key: node.id, element: create(node.id, drawNode(node, rect)) },
    ];
  });

  return { placed: [...heads, ...arrows], height: bottom - top };
}

function layoutMind(topics: Topic[], [left, top]: Point, create: CreateElement): PlacedBlock {
  const parents = new Set(topics.map(({ parent }) => parent));
  const leafCount = topics.filter((_, index) => !parents.has(index)).length;
  const height = Math.max(leafCount, 1) * TOPIC_HEIGHT;

  const placed = topics.map(({ text, parent }, index): PlacedElement => {
    const key = `topic/${index}`;
    if (parent !== null) {
      return { key, element: create(key, createTopic(text) as PlaitElement), parentKey: `topic/${parent}` };
    }
    const root = createRootTopic(text) as PlaitElement;
    root.points = [[left, top + (height - MIN_SIZE.height) / 2]];
    return { key, element: create(key, root) };
  });
  return { placed, height };
}

function layoutNotes(
  notes: Extract<Block, { kind: 'notes' }>['notes'],
  [left, top]: Point,
  create: CreateElement,
): PlacedBlock {
  const sizes = notes.map(({ text }) => estimateStickySize(text));
  const width = Math.max(0, ...sizes.map((size) => size.width));
  const height = Math.max(0, ...sizes.map((size) => size.height));
  const placed = notes.map(({ text, color }, index): PlacedElement => {
    const key = `note/${index}`;
    const x = left + (index % NOTES_PER_ROW) * (width + NOTE_GAP);
    const y = top + Math.floor(index / NOTES_PER_ROW) * (height + NOTE_GAP);
    return { key, element: create(key, createStickyNoteElement({ points: [[x, y], [x + width, y + height]], text, color })) };
  });
  return { placed, height: Math.ceil(notes.length / NOTES_PER_ROW) * (height + NOTE_GAP) };
}

async function layoutBlock(
  board: PlaitBoard,
  block: Block,
  origin: Point,
  create: CreateElement,
): Promise<PlacedBlock> {
  switch (block.kind) {
    case 'title': {
      const element = drawText(board, [{ text: block.text, bold: true, 'font-size': String(TITLE_FONT_SIZE) }], origin, TITLE_FONT_SIZE);
      return { placed: [{ key: 'title', element: create('title', element) }], height: element.points[1][1] - origin[1] };
    }
    case 'flow':
      return layoutFlow(board, block, origin, create);
    case 'sequence':
      return layoutSequence(board, block, origin, create);
    case 'mind':
      return layoutMind(block.topics, origin, create);
    case 'notes':
      return layoutNotes(block.notes, origin, create);
  }
}

export async function layoutDrawing(
  board: PlaitBoard,
  blocks: Block[],
  [left, top]: Point,
  idOf: (key: string) => string,
): Promise<PlacedElement[]> {
  const drawing: PlacedElement[] = [];
  await loadBoardFonts();
  let y = top;
  for (const [index, block] of blocks.entries()) {
    const nameOf = (key: string) => `${index}/${key}`;
    const { placed, height } = await layoutBlock(board, block, [left, y], (key, element) => ({
      ...element,
      id: idOf(nameOf(key)),
    }));
    y += height + (block.kind === 'title' ? TITLE_GAP : BLOCK_GAP);
    const isStillWriting = index === blocks.length - 1;
    for (const item of placed) {
      drawing.push({
        ...item,
        key: nameOf(item.key),
        isLoose: item.isLoose && isStillWriting,
        ...(item.parentKey && { parentKey: nameOf(item.parentKey) }),
      });
    }
  }
  return drawing;
}
