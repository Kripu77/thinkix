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
import { FRAME_TYPE, createRootTopic, createTopic, withLink, type Link } from '@thinkix/plait-utils';
import { createStickyNoteElement, estimateStickySize } from '../elements/sticky-note';
import { GROUP_INSET, clearOfLines, joinOutlines, layoutGraph, toEvenSize, type GraphArrow, type GraphBox, type Route, type RunElk } from './graph-layout';
import { layoutGrid } from './even-grid';
import { getIconLeaves } from './icons';
import { SHAPES, TINTS, type Size } from './shapes';

export interface PlacedElement {
  key: string;
  element: PlaitElement;
  parentKey?: string;
  isBackground?: boolean;
  isLoose?: boolean;
}

interface PlacedBlock {
  placed: PlacedElement[];
  width: number;
  height: number;
}

interface Slide {
  index: number;
  title: PlacedBlock;
  bodyTop: number;
  body: PlacedBlock;
}

type FrameBlock = Extract<Block, { kind: 'frame' }>;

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
const TOPIC_GAP = 72;
const SLIDE: Size = { width: 960, height: 540 };
const SLIDE_FONT_SIZE = { label: '18', detail: '15' };
const SLIDE_PADDING = 48;
const SLIDE_GAP = 80;

const CONNECTOR = '#64748b';
const DETAIL_COLOR = 'color-mix(in srgb, currentColor 65%, transparent)';
const NODE_STROKE = '#94a3b8';
const GROUP_STYLE = { fill: 'rgba(100, 116, 139, 0.07)', strokeColor: 'rgba(100, 116, 139, 0.45)', strokeWidth: HAIRLINE };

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

function enlarge(leaves: CustomText[]): CustomText[] {
  return leaves.map((leaf) => {
    const isDetail = leaf['font-size'] && !('font-family' in leaf);
    return { ...leaf, 'font-size': isDetail ? SLIDE_FONT_SIZE.detail : SLIDE_FONT_SIZE.label };
  });
}

function getNodeSize(board: PlaitBoard, node: FlowNode, leaves: CustomText[]): Size {
  const { textWidth = MAX_TEXT_WIDTH, grow, scale = { width: 1, height: 1 } } = getShape(node);
  const padding = PADDING.width + (grow?.width ?? 0);
  const text = measureInBox(board, leaves, textWidth, padding);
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

function drawNode(node: FlowNode, rect: RectangleClient, leaves: CustomText[]): PlaitGeometry {
  const style = node.color ? TINTS[node.color] : { fill: FILLS.surface, strokeColor: NODE_STROKE };
  const element = shape(
    getShape(node).kind,
    rect,
    style,
    { rect, leaves },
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
  room?: Size,
): Promise<PlacedBlock> {
  const nodes = [...block.nodes.values()];
  const childrenOf = Map.groupBy(nodes, ({ parentId }) => parentId);
  const isLarge = room && childrenOf.size === 1;
  const getWords = (node: FlowNode) => (isLarge ? enlarge(getLeaves(node, links)) : getLeaves(node, links));
  const boxes = nodes.map((node): GraphBox => ({
    id: node.id,
    parentId: node.parentId,
    size: childrenOf.has(node.id) ? measure(board, getGroupTitle(node, links)) : getNodeSize(board, node, getWords(node)),
    isDecision: getShape(node) === SHAPES.diamond,
  }));
  const arrows = block.edges.map(({ from, to, label }): GraphArrow => ({
    from,
    to,
    ...(label && { labelSize: measureLabel(board, label) }),
  }));
  const { rects, routes, width, height } =
    arrows.length > 0
      ? await layoutGraph(runElk, boxes, arrows, block.direction, () => [left, top])
      : { ...layoutGrid(boxes, [left, top], room), routes: new Map<GraphArrow, Route>() };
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
      const element = create(node.id, drawNode(node, rect, getWords(node))) as PlaitGeometry;
      drawn.set(node.id, element);
      placed.push({ key: node.id, element, isLoose: !connected.has(node.id) });
    }
    placeReadyArrows();
  }

  return { placed, width, height };
}

function layoutSequence(
  board: PlaitBoard,
  block: GraphBlock,
  [left, top]: Point,
  create: CreateElement,
  links: Links,
): PlacedBlock {
  const actors = [...block.nodes.values()].map((node) => ({ node, size: getNodeSize(board, node, getLeaves(node, links)), x: 0 }));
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
      { key: node.id, element: create(node.id, drawNode(node, rect, getLeaves(node, links))) },
    ];
  });

  const last = actors[actors.length - 1];
  return { placed: [...heads, ...arrows], width: last ? last.x + last.size.width / 2 : 0, height: bottom - top };
}

function markTopic(topic: PlaitElement, links: Links, source?: string): PlaitElement {
  const { data } = topic;
  return { ...topic, data: { ...data, topic: { ...data.topic, children: mark(data.topic.children, links, source) } } };
}

function measureMind(board: PlaitBoard, topics: Topic[]): number {
  const getDepth = ({ parent }: Topic): number => (parent === null ? 0 : getDepth(topics[parent]) + 1);
  const levels = Map.groupBy(topics, getDepth);
  const widths = [...levels.values()].map((level) => Math.max(...level.map(({ text }) => measure(board, [{ text }]).width)));
  return widths.reduce((sum, width) => sum + width + TOPIC_GAP, 0);
}

function layoutMind(board: PlaitBoard, topics: Topic[], [left, top]: Point, create: CreateElement, links: Links): PlacedBlock {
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
  return { placed, width: measureMind(board, topics), height };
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
  return {
    placed,
    width: Math.min(notes.length, NOTES_PER_ROW) * (width + NOTE_GAP) - NOTE_GAP,
    height: Math.ceil(notes.length / NOTES_PER_ROW) * (height + NOTE_GAP) - NOTE_GAP,
  };
}

async function layoutBlock(
  board: PlaitBoard,
  block: Block,
  origin: Point,
  create: CreateElement,
  runElk: RunElk,
  links: Links,
  room?: Size,
): Promise<PlacedBlock> {
  switch (block.kind) {
    case 'frame':
    case 'title': {
      const words = [{ text: block.text, bold: true, 'font-size': String(TITLE_FONT_SIZE) }];
      const element = drawText(board, mark(words, links, block.source), origin, TITLE_FONT_SIZE);
      const [, [right, bottom]] = element.points;
      return { placed: [{ key: 'title', element: create('title', element) }], width: right - origin[0], height: bottom - origin[1] };
    }
    case 'flow':
      return layoutFlow(board, block, origin, create, runElk, links, room);
    case 'sequence':
      return layoutSequence(board, block, origin, create, links);
    case 'mind':
      return layoutMind(board, block.topics, origin, create, links);
    case 'notes':
      return layoutNotes(block.notes, origin, create, links);
  }
}

function moveBy({ element, ...item }: PlacedElement, dx: number, dy: number): PlacedElement {
  const points = element.points?.map(([x, y]): Point => [x + dx, y + dy]);
  return { ...item, element: { ...element, ...(points && { points }) } };
}

function fitSlide(slides: Slide[]): Size {
  const widest = Math.max(...slides.map(({ title, body }) => Math.max(title.width, body.width)));
  const tallest = Math.max(...slides.map(({ bodyTop, body }) => bodyTop + body.height));
  const ratio = SLIDE.width / SLIDE.height;
  const width = Math.max(SLIDE.width, widest + SLIDE_PADDING * 2, (tallest + SLIDE_PADDING * 2) * ratio);
  return toEvenSize({ width, height: width / ratio });
}

function splitAtFrames(blocks: Block[]): number[][] {
  const parts: number[][] = [[]];
  blocks.forEach(({ kind }, index) => {
    if (kind === 'frame') parts.push([index]);
    else parts[parts.length - 1].push(index);
  });
  return parts;
}

export async function layoutDrawing(
  board: PlaitBoard,
  blocks: Block[],
  [left, top]: Point,
  idOf: (key: string) => string,
  runElk: RunElk,
  links: Links = new Map(),
): Promise<PlacedElement[]> {
  const place = async (index: number, origin: Point, room?: Size): Promise<PlacedBlock> => {
    const nameOf = (key: string) => `${index}/${key}`;
    const create: CreateElement = (key, element) => ({ ...element, id: idOf(nameOf(key)) });
    const { placed, ...size } = await layoutBlock(board, blocks[index], origin, create, runElk, links, room);
    const isStillWriting = index === blocks.length - 1;
    return {
      ...size,
      placed: placed.map((item) => ({
        ...item,
        key: nameOf(item.key),
        isLoose: item.isLoose && isStillWriting,
        ...(item.parentKey && { parentKey: nameOf(item.parentKey) }),
      })),
    };
  };

  const stack = async (indexes: number[], room?: Size): Promise<PlacedBlock> => {
    const parts = await Promise.all(indexes.map((index) => place(index, [0, 0], indexes.length === 1 ? room : undefined)));
    const spaces = indexes.map((index) => (blocks[index].kind === 'title' ? TITLE_GAP : BLOCK_GAP));
    const getBottom = (count: number) => parts.slice(0, count).reduce((sum, { height }, part) => sum + height + spaces[part], 0);
    return {
      placed: parts.flatMap(({ placed }, part) => placed.map((item) => moveBy(item, 0, getBottom(part)))),
      width: Math.max(0, ...parts.map((part) => part.width)),
      height: Math.max(0, getBottom(parts.length) - (spaces.at(-1) ?? 0)),
    };
  };

  const fillSlides = (size: Size, slides: number[][]): Promise<Slide[]> =>
    Promise.all(slides.map(async ([index, ...inside]) => {
      const title = await place(index, [0, 0]);
      const bodyTop = title.height + TITLE_GAP;
      const room = { width: size.width - SLIDE_PADDING * 2, height: size.height - SLIDE_PADDING * 2 - bodyTop };
      return { index, title, bodyTop, body: await stack(inside, room) };
    }));

  const [loose, ...slides] = splitAtFrames(blocks);
  const above = await stack(loose);
  const first = await fillSlides(SLIDE, slides);
  const { width, height } = fitSlide(first);
  const parts = width > SLIDE.width ? await fillSlides({ width, height }, slides) : first;
  const slideTop = top + (loose.length > 0 ? above.height + BLOCK_GAP : 0);

  const drawing = above.placed.map((item) => moveBy(item, left, top));
  for (const [position, { index, title, bodyTop, body }] of parts.entries()) {
    const x = left + position * (width + SLIDE_GAP);
    const key = `${index}/frame`;
    const { name } = blocks[index] as FrameBlock;
    const points: Point[] = [[x, slideTop], [x + width, slideTop + height]];
    const frame: PlaitElement = { id: idOf(key), type: FRAME_TYPE, name, points };
    const [innerLeft, innerTop] = [x + SLIDE_PADDING, slideTop + SLIDE_PADDING];
    const spareX = Math.floor((width - SLIDE_PADDING * 2 - body.width) / 2);
    const spareY = Math.floor((height - SLIDE_PADDING * 2 - bodyTop - body.height) / 2);
    const inside = [
      ...title.placed.map((item) => moveBy(item, innerLeft, innerTop)),
      ...body.placed.map((item) => moveBy(item, innerLeft + spareX, innerTop + bodyTop + spareY)),
    ];
    drawing.push(
      { key, element: frame, isBackground: true },
      ...inside.map((item) => (item.parentKey ? item : { ...item, element: { ...item.element, frameId: frame.id } })),
    );
  }
  return drawing;
}
