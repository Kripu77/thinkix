import type { PlaitBoard, PlaitElement, Point, RectangleClient } from '@plait/core';
import { Alignment, DEFAULT_FONT_FAMILY, StrokeStyle, measureElement, type CustomText } from '@plait/common';
import {
  ArrowLineMarkerType,
  ArrowLineShape,
  BasicShapes,
  createGeometryElement,
  type PlaitGeometry,
} from '@plait/draw';
import { FILLS, HAIRLINE, attach, line, positionOnLine, richText, shape } from '@thinkix/mermaid-to-thinkix/elements';
import type { Block, FlowEdge, FlowNode, GraphBlock, Topic } from 'thinkix-dsl';
import { createRootTopic, createTopic, withLink, type Link } from '@thinkix/plait-utils';
import { createStickyNoteElement, estimateStickySize } from '../elements/sticky-note';
import type { StickyColorName } from '@thinkix/shared';
import { GROUP_INSET, clearOfLines, joinOutlines, layoutGraph, toEvenSize, type GraphArrow, type GraphBox, type RunElk } from './graph-layout';
import { getIconLeaves } from './icons';
import { SHAPES, type Size } from './shapes';

export interface PlacedElement {
  key: string;
  element: PlaitElement;
  parentKey?: string;
  isBackground?: boolean;
  isLoose?: boolean;
}

interface PlacedBlock {
  placed: PlacedElement[];
  height: number;
}

export type Links = Map<string, Link>;

type CreateElement = (key: string, element: PlaitElement) => PlaitElement;

const FONT_SIZE = 14;
const TITLE_FONT_SIZE = 22;
const LABEL_FONT_SIZE = 12;
const MAX_TEXT_WIDTH = 200;
const MAX_BOX_WIDTH = 800;
const MAX_TITLE_WIDTH = 720;
const INDENT = '\u2002';
const PADDING: Size = { width: 40, height: 24 };
const TEXT_INSET = 8;
const MIN_SIZE: Size = { width: 88, height: 44 };
const BLOCK_GAP = 64;
const TITLE_GAP = 28;
const ACTOR_GAP = 64;
const MESSAGE_GAP = 52;
const SELF_MESSAGE: Size = { width: 48, height: 26 };
const TOPIC_HEIGHT = 58;
const NOTE_GAP = 32;
const NOTES_PER_ROW = 4;

const CONNECTOR = '#64748b';
const DETAIL_COLOR = 'color-mix(in srgb, currentColor 65%, transparent)';
const NODE_STROKE = '#94a3b8';
const GROUP_STYLE = { fill: 'rgba(100, 116, 139, 0.07)', strokeColor: 'rgba(100, 116, 139, 0.45)', strokeWidth: HAIRLINE };

const TINTS: Record<StickyColorName, { fill: string; strokeColor: string }> = {
  yellow: { fill: 'rgba(234, 179, 8, 0.16)', strokeColor: '#ca8a04' },
  blue: { fill: 'rgba(59, 130, 246, 0.14)', strokeColor: '#3b82f6' },
  green: { fill: 'rgba(16, 185, 129, 0.14)', strokeColor: '#10b981' },
  pink: { fill: 'rgba(236, 72, 153, 0.13)', strokeColor: '#ec4899' },
  purple: { fill: 'rgba(139, 92, 246, 0.15)', strokeColor: '#8b5cf6' },
  orange: { fill: 'rgba(249, 115, 22, 0.14)', strokeColor: '#f97316' },
};

function measure(board: PlaitBoard, leaves: CustomText[], fontSize = FONT_SIZE, maxWidth?: number): Size {
  return measureElement(board, richText(leaves), { fontSize, fontFamily: DEFAULT_FONT_FAMILY }, maxWidth);
}

function mark(leaves: CustomText[], links: Links, source?: string): CustomText[] {
  const link = source && links.get(source);
  return link ? (withLink({ children: leaves }, link).children as CustomText[]) : leaves;
}

function getIcons({ icon, source }: FlowNode, links: Links): CustomText[] {
  return source && links.has(source) ? [] : getIconLeaves(icon);
}

function getLeaves(node: FlowNode, links: Links): CustomText[] {
  const { label, detail, fields, source } = node;
  const icons = getIcons(node, links);
  const small = detail ? [{ text: `\n${fields.length > 0 ? INDENT : ''}${detail}`, 'font-size': String(LABEL_FONT_SIZE), color: DETAIL_COLOR }] : [];
  if (fields.length === 0) return mark([...icons, { text: label, bold: Boolean(detail) }, ...small], links, source);
  const rows = fields.map((field) => `\n${INDENT}${field}`);
  return mark([{ text: INDENT }, ...icons, { text: label, bold: true }, ...small, { text: rows.join('') }], links, source);
}

const getGroupTitle = (node: FlowNode, links: Links): CustomText[] =>
  mark([...getIcons(node, links), { text: node.label, bold: true }], links, node.source);

const getShape = ({ shape: name, fields }: FlowNode) => SHAPES[fields.length > 0 ? 'box' : name];

function measureInBox(board: PlaitBoard, leaves: CustomText[], maxWidth: number, padding: number): Size {
  const text = measure(board, leaves, FONT_SIZE, maxWidth);
  const room = Math.ceil(text.width) + padding;
  const settled = measure(board, leaves, FONT_SIZE, room);
  return settled.width > text.width && room < MAX_BOX_WIDTH ? measureInBox(board, leaves, room, padding) : text;
}

function getNodeSize(board: PlaitBoard, node: FlowNode, links: Links): Size {
  const { textWidth = MAX_TEXT_WIDTH, grow, scale = { width: 1, height: 1 } } = getShape(node);
  const padding = PADDING.width + (grow?.width ?? 0);
  const text = measureInBox(board, getLeaves(node, links), textWidth, padding);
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
  // Plait wraps self-sized text at 476px.
  return { ...element, autoSize: false } as PlaitGeometry;
}

function drawNode(node: FlowNode, rect: RectangleClient, links: Links): PlaitGeometry {
  const style = node.color ? TINTS[node.color] : { fill: FILLS.surface, strokeColor: NODE_STROKE };
  const element = shape(
    getShape(node).kind,
    rect,
    style,
    { rect, leaves: getLeaves(node, links) },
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

async function layoutFlow(
  board: PlaitBoard,
  block: GraphBlock,
  [left, top]: Point,
  create: CreateElement,
  runElk: RunElk,
  links: Links,
): Promise<PlacedBlock> {
  const nodes = [...block.nodes.values()];
  const childrenOf = Map.groupBy(nodes, ({ parentId }) => parentId);
  const boxes = nodes.map((node): GraphBox => ({
    id: node.id,
    parentId: node.parentId,
    size: childrenOf.has(node.id) ? measure(board, getGroupTitle(node, links)) : getNodeSize(board, node, links),
    isDecision: getShape(node) === SHAPES.diamond,
  }));
  const arrows = block.edges.map(({ from, to, label }): GraphArrow => ({
    from,
    to,
    ...(label && { labelSize: measureLabel(board, label) }),
  }));
  const { rects, routes, height } = await layoutGraph(runElk, boxes, arrows, block.direction, () => [left, top]);
  const lines = [...routes.values()].map(({ points }) => points);

  const connected = new Set(block.edges.flatMap(({ from, to }) => [from, to]));
  const drawn = new Map<string, PlaitGeometry>();
  const placed: PlacedElement[] = [];

  const placeGroup = (group: FlowNode) => {
    if (drawn.has(group.id)) return;
    if (group.parentId) placeGroup(block.nodes.get(group.parentId)!);
    const rect = rects.get(group.id)!;
    const frameKey = `${group.id}/frame`;
    const titleKey = `${group.id}/title`;
    const style = group.color ? { ...GROUP_STYLE, strokeColor: TINTS[group.color].strokeColor } : GROUP_STYLE;
    const frame = create(frameKey, shape(BasicShapes.roundRectangle, rect, style));
    const title = drawText(board, getGroupTitle(group, links), [rect.x + GROUP_INSET, rect.y + GROUP_INSET - 2], FONT_SIZE);
    title.points = clearOfLines(title.points, rect.x + rect.width - GROUP_INSET, lines);
    drawn.set(group.id, frame as PlaitGeometry);
    placed.push(
      { key: frameKey, element: frame, isBackground: true },
      { key: titleKey, element: create(titleKey, title), isBackground: true },
    );
  };

  const pendingArrows = new Set(arrows);
  const placeReadyArrows = () => {
    for (const arrow of pendingArrows) {
      const index = arrows.indexOf(arrow);
      const ends = [drawn.get(arrow.from), drawn.get(arrow.to)];
      const route = routes.get(arrow);
      if (!ends[0] || !ends[1] || !route) continue;

      const points = joinOutlines(route.points, ends[0], ends[1]);
      const key = `edge/${index}`;
      const element = drawEdge(block.edges[index], points, ends, route.labelAt);
      placed.push({ key, element: create(key, { ...element, shape: ArrowLineShape.elbow }) });
      pendingArrows.delete(arrow);
    }
  };

  const along = block.direction === 'right' ? 'x' : 'y';
  const inReadingOrder = nodes
    .map((node) => ({ node, rect: rects.get(node.id)! }))
    .sort((a, b) => a.rect[along] - b.rect[along] || a.rect.x + a.rect.y - b.rect.x - b.rect.y);
  for (const { node, rect } of inReadingOrder) {
    if (node.isGroup) {
      if (!childrenOf.has(node.id)) placeGroup(node);
    } else {
      if (node.parentId) placeGroup(block.nodes.get(node.parentId)!);
      const element = create(node.id, drawNode(node, rect, links)) as PlaitGeometry;
      drawn.set(node.id, element);
      placed.push({ key: node.id, element, isLoose: !connected.has(node.id) });
    }
    placeReadyArrows();
  }

  return { placed, height };
}

function layoutSequence(
  board: PlaitBoard,
  block: GraphBlock,
  [left, top]: Point,
  create: CreateElement,
  links: Links,
): PlacedBlock {
  const actors = [...block.nodes.values()].map((node) => ({ node, size: getNodeSize(board, node, links), x: 0 }));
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
      { key: node.id, element: create(node.id, drawNode(node, rect, links)) },
    ];
  });

  return { placed: [...heads, ...arrows], height: bottom - top };
}

function markTopic(topic: PlaitElement, links: Links, source?: string): PlaitElement {
  const { data } = topic;
  return { ...topic, data: { ...data, topic: { ...data.topic, children: mark(data.topic.children, links, source) } } };
}

function layoutMind(topics: Topic[], [left, top]: Point, create: CreateElement, links: Links): PlacedBlock {
  const parents = new Set(topics.map(({ parent }) => parent));
  const leafCount = topics.filter((_, index) => !parents.has(index)).length;
  const height = Math.max(leafCount, 1) * TOPIC_HEIGHT;

  const placed = topics.map(({ text, source, parent }, index): PlacedElement => {
    const key = `topic/${index}`;
    if (parent !== null) {
      return { key, element: create(key, markTopic(createTopic(text) as PlaitElement, links, source)), parentKey: `topic/${parent}` };
    }
    const root = markTopic(createRootTopic(text) as PlaitElement, links, source);
    root.points = [[left, top + (height - MIN_SIZE.height) / 2]];
    return { key, element: create(key, root) };
  });
  return { placed, height };
}

function layoutNotes(
  notes: Extract<Block, { kind: 'notes' }>['notes'],
  [left, top]: Point,
  create: CreateElement,
  links: Links,
): PlacedBlock {
  const sizes = notes.map(({ text }) => estimateStickySize(text));
  const width = Math.max(0, ...sizes.map((size) => size.width));
  const height = Math.max(0, ...sizes.map((size) => size.height));
  const placed = notes.map(({ text, color, source }, index): PlacedElement => {
    const key = `note/${index}`;
    const x = left + (index % NOTES_PER_ROW) * (width + NOTE_GAP);
    const y = top + Math.floor(index / NOTES_PER_ROW) * (height + NOTE_GAP);
    const note = createStickyNoteElement({ points: [[x, y], [x + width, y + height]], text, color });
    note.text.children = mark(note.text.children, links, source);
    return { key, element: create(key, note) };
  });
  return { placed, height: Math.ceil(notes.length / NOTES_PER_ROW) * (height + NOTE_GAP) };
}

async function layoutBlock(
  board: PlaitBoard,
  block: Block,
  origin: Point,
  create: CreateElement,
  runElk: RunElk,
  links: Links,
): Promise<PlacedBlock> {
  switch (block.kind) {
    case 'title': {
      const words = [{ text: block.text, bold: true, 'font-size': String(TITLE_FONT_SIZE) }];
      const element = drawText(board, mark(words, links, block.source), origin, TITLE_FONT_SIZE);
      return { placed: [{ key: 'title', element: create('title', element) }], height: element.points[1][1] - origin[1] };
    }
    case 'flow':
      return layoutFlow(board, block, origin, create, runElk, links);
    case 'sequence':
      return layoutSequence(board, block, origin, create, links);
    case 'mind':
      return layoutMind(block.topics, origin, create, links);
    case 'notes':
      return layoutNotes(block.notes, origin, create, links);
  }
}

export async function layoutDrawing(
  board: PlaitBoard,
  blocks: Block[],
  [left, top]: Point,
  idOf: (key: string) => string,
  runElk: RunElk,
  links: Links = new Map(),
): Promise<PlacedElement[]> {
  const drawing: PlacedElement[] = [];
  let y = top;
  for (const [index, block] of blocks.entries()) {
    const nameOf = (key: string) => `${index}/${key}`;
    const { placed, height } = await layoutBlock(board, block, [left, y], (key, element) => ({
      ...element,
      id: idOf(nameOf(key)),
    }), runElk, links);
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
