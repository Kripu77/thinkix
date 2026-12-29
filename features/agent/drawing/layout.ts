import { Graph, layout } from '@dagrejs/dagre';
import type { PlaitBoard, PlaitElement, Point, RectangleClient } from '@plait/core';
import { Alignment, DEFAULT_FONT_FAMILY, StrokeStyle, measureElement, type CustomText } from '@plait/common';
import {
  ArrowLineMarkerType,
  BasicShapes,
  FlowchartSymbols,
  createGeometryElement,
  type GeometryShapes,
  type PlaitGeometry,
} from '@plait/draw';
import { FILLS, HAIRLINE, attach, line, positionOnLine, richText, shape } from '@thinkix/mermaid-to-thinkix/elements';
import { createRootTopic, createTopic } from '@thinkix/plait-utils';
import { createStickyNoteElement, estimateStickySize } from '@/features/board/utils';
import { STICKY_COLORS } from '@/shared/constants';
import type { Block, FlowEdge, FlowNode, GraphBlock, NodeShape, Topic } from './parse';

export interface PlacedElement {
  /** Names the same thing in every layout of one drawing, so it can be moved instead of redrawn. */
  key: string;
  element: PlaitElement;
  parentKey?: string;
  isBackground?: boolean;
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
const MAX_TEXT_WIDTH = 200;
const INDENT = '\u2002';
const PADDING: Size = { width: 40, height: 24 };
const MIN_SIZE: Size = { width: 88, height: 44 };
const BLOCK_GAP = 64;
const TITLE_GAP = 28;
const GROUP_HEADER = 32;
const GROUP_INSET = 14;
const ACTOR_GAP = 64;
const MESSAGE_GAP = 52;
const SELF_MESSAGE: Size = { width: 48, height: 26 };
const TOPIC_HEIGHT = 58;
const NOTE_GAP = 20;
const NOTES_PER_ROW = 4;

const SHAPES: Record<NodeShape, { kind: GeometryShapes; grow?: Partial<Size>; scale?: Size }> = {
  box: { kind: BasicShapes.roundRectangle },
  pill: { kind: FlowchartSymbols.terminal, grow: { width: 16 } },
  oval: { kind: BasicShapes.ellipse, scale: { width: 1.25, height: 1.35 } },
  diamond: { kind: BasicShapes.diamond, scale: { width: 1.5, height: 1.8 } },
  database: { kind: FlowchartSymbols.database, grow: { height: 28 } },
  document: { kind: FlowchartSymbols.document, grow: { height: 16 } },
  cloud: { kind: BasicShapes.cloud, scale: { width: 1.4, height: 1.7 } },
  hexagon: { kind: FlowchartSymbols.preparation, grow: { width: 32 } },
};

function measure(board: PlaitBoard, leaves: CustomText[], fontSize = FONT_SIZE, maxWidth?: number): Size {
  return measureElement(board, richText(leaves), { fontSize, fontFamily: DEFAULT_FONT_FAMILY }, maxWidth);
}

function getLeaves({ label, fields }: FlowNode): CustomText[] {
  if (fields.length === 0) return [{ text: label }];
  const rows = fields.map((field) => `\n${INDENT}${field}`);
  return [{ text: INDENT + label, bold: true }, { text: rows.join('') }];
}

// A list of fields needs straight sides, whatever shape was asked for.
const getShape = ({ shape: name, fields }: FlowNode) => SHAPES[fields.length > 0 ? 'box' : name];

function getNodeSize(board: PlaitBoard, node: FlowNode): Size {
  const text = measure(board, getLeaves(node), FONT_SIZE, MAX_TEXT_WIDTH);
  const { grow, scale = { width: 1, height: 1 } } = getShape(node);
  const width = (text.width + PADDING.width + (grow?.width ?? 0)) * scale.width;
  const height = (text.height + PADDING.height + (grow?.height ?? 0)) * scale.height;
  return { width: Math.ceil(Math.max(width, MIN_SIZE.width)), height: Math.ceil(Math.max(height, MIN_SIZE.height)) };
}

function drawText(board: PlaitBoard, text: string, [x, y]: Point, fontSize: number): PlaitGeometry {
  const leaves = [{ text, bold: true, 'font-size': String(fontSize) }];
  const { width, height } = measure(board, leaves, fontSize);
  return createGeometryElement(
    BasicShapes.text,
    [[x, y], [x + width + PADDING.width, y + height]],
    richText(leaves, Alignment.left),
  );
}

function drawNode(node: FlowNode, rect: RectangleClient): PlaitGeometry {
  const colors = node.color && STICKY_COLORS[node.color];
  const element = shape(
    getShape(node).kind,
    rect,
    colors && { fill: colors.fill, strokeColor: colors.stroke },
    { rect, leaves: getLeaves(node) },
  );
  if (node.fields.length > 0) element.text!.align = Alignment.left;
  return element;
}

function drawEdge(edge: FlowEdge, points: Point[], ends: (PlaitGeometry | undefined)[], labelAt?: Point): PlaitElement {
  const marker = (isShown: boolean) => (isShown ? ArrowLineMarkerType.arrow : ArrowLineMarkerType.none);
  return line(points, {
    curved: true,
    source: attach(ends[0], points[0], marker(edge.hasStartArrow)),
    target: attach(ends[1], points[points.length - 1], marker(edge.hasEndArrow)),
    texts: labelAt ? [{ text: richText([{ text: edge.label }]), position: positionOnLine(points, labelAt) }] : [],
    ...(edge.isDashed && { strokeStyle: StrokeStyle.dashed }),
  });
}

function layoutFlow(board: PlaitBoard, block: GraphBlock, [left, top]: Point, create: CreateElement): PlacedBlock {
  const nodes = [...block.nodes.values()];
  const childrenOf = Map.groupBy(nodes, ({ parentId }) => parentId);
  const isFilledGroup = (node: FlowNode) => node.isGroup && childrenOf.has(node.id);
  // Dagre can only connect plain nodes, so an arrow to a group ends at the first node inside it.
  const resolveEnd = (id: string): string => {
    const node = block.nodes.get(id)!;
    return isFilledGroup(node) ? resolveEnd(childrenOf.get(id)![0].id) : id;
  };

  const graph = new Graph({ compound: true, multigraph: true });
  const hasGroups = nodes.some(isFilledGroup);
  const rankdir = block.direction === 'right' ? 'LR' : 'TB';
  graph.setGraph({ rankdir, nodesep: 40, ranksep: hasGroups ? 72 : 56, edgesep: hasGroups ? 44 : 24 });
  for (const node of nodes) graph.setNode(node.id, isFilledGroup(node) ? {} : getNodeSize(board, node));
  for (const { id, parentId } of nodes) if (parentId) graph.setParent(id, parentId);
  block.edges.forEach((edge, index) => {
    const label = edge.label && measure(board, [{ text: edge.label }], FONT_SIZE, MAX_TEXT_WIDTH);
    const size = label ? { width: label.width + 20, height: label.height + 8, labelpos: 'c' } : {};
    graph.setEdge(resolveEnd(edge.from), resolveEnd(edge.to), size, String(index));
  });
  layout(graph);

  const offsetY = top + (hasGroups ? GROUP_HEADER : 0);
  const rectOf = (id: string): RectangleClient => {
    const { x, y, width, height } = graph.node(id) as RectangleClient;
    return { x: left + x - width / 2, y: offsetY + y - height / 2, width, height };
  };

  const drawn = new Map<string, PlaitGeometry>();
  const placed: PlacedElement[] = nodes.filter(({ isGroup }) => isGroup).flatMap((group) => {
    const { x, y, width, height } = rectOf(group.id);
    const header = isFilledGroup(group) ? GROUP_HEADER - GROUP_INSET : 0;
    const rect = { x, y: y - header, width, height: height + header };
    const fill = group.color ? STICKY_COLORS[group.color].fill : FILLS.mutedSurface;
    const frame = create(
      `${group.id}/frame`,
      shape(BasicShapes.roundRectangle, rect, { fill, strokeWidth: HAIRLINE }),
    );
    const title = drawText(board, group.label, [x + GROUP_INSET, rect.y + GROUP_INSET], FONT_SIZE);
    drawn.set(group.id, frame as PlaitGeometry);
    return [
      { key: `${group.id}/frame`, element: frame, isBackground: true },
      { key: `${group.id}/title`, element: create(`${group.id}/title`, title), isBackground: true },
    ];
  });

  for (const node of nodes) {
    if (node.isGroup) continue;
    const element = create(node.id, drawNode(node, rectOf(node.id))) as PlaitGeometry;
    drawn.set(node.id, element);
    placed.push({ key: node.id, element });
  }

  block.edges.forEach((edge, index) => {
    const ends = [resolveEnd(edge.from), resolveEnd(edge.to)];
    const route = graph.edge(ends[0], ends[1], String(index)) as { points: { x: number; y: number }[]; x?: number; y?: number };
    const points = route.points.map(({ x, y }): Point => [left + x, offsetY + y]);
    const labelAt: Point | undefined = edge.label ? [left + route.x!, offsetY + route.y!] : undefined;
    const key = `edge/${index}`;
    placed.push({ key, element: create(key, drawEdge(edge, points, ends.map((id) => drawn.get(id)), labelAt)) });
  });

  return { placed, height: (graph.graph().height ?? 0) + offsetY - top };
}

function layoutSequence(board: PlaitBoard, block: GraphBlock, [left, top]: Point, create: CreateElement): PlacedBlock {
  const actors = [...block.nodes.values()].map((node) => ({ node, size: getNodeSize(board, node), x: 0 }));
  const indexOf = new Map(actors.map(({ node }, index) => [node.id, index]));
  const messages = block.edges.map((edge) => ({
    edge,
    from: indexOf.get(edge.from)!,
    to: indexOf.get(edge.to)!,
    label: edge.label ? measure(board, [{ text: edge.label }]) : { width: 0, height: 0 },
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
    return { key, element: create(key, { ...element, shape: 'straight' }) };
  });
  bottom += MESSAGE_GAP / 2;

  const heads = actors.flatMap(({ node, size, x }): PlacedElement[] => {
    const rect = { x: left + x - size.width / 2, y: top, width: size.width, height: headHeight };
    const lifeline = line([[left + x, top + headHeight], [left + x, bottom]], {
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

function layoutBlock(board: PlaitBoard, block: Block, origin: Point, create: CreateElement): PlacedBlock {
  switch (block.kind) {
    case 'title': {
      const element = drawText(board, block.text, origin, TITLE_FONT_SIZE);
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

export function layoutDrawing(
  board: PlaitBoard,
  blocks: Block[],
  [left, top]: Point,
  idOf: (key: string) => string,
): PlacedElement[] {
  let y = top;
  return blocks.flatMap((block, index) => {
    const nameOf = (key: string) => `${index}/${key}`;
    const { placed, height } = layoutBlock(board, block, [left, y], (key, element) => ({
      ...element,
      id: idOf(nameOf(key)),
    }));
    y += height + (block.kind === 'title' ? TITLE_GAP : BLOCK_GAP);
    return placed.map((item) => ({
      ...item,
      key: nameOf(item.key),
      ...(item.parentKey && { parentKey: nameOf(item.parentKey) }),
    }));
  });
}
