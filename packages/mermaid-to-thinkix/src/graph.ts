import type { PlaitElement, PlaitGroup, Point, RectangleClient } from '@plait/core';
import { StrokeStyle } from '@plait/common';
import {
  ArrowLineMarkerType,
  BasicShapes,
  FlowchartSymbols,
  type GeometryShapes,
  type GeometryStyleOptions,
  type PlaitGeometry,
} from '@plait/draw';
import { FILLS, HAIRLINE, INK, OUTLINE, attach, group, line, richText, shape, textBlock } from './elements';
import { centerOf, measureShape, readLabel, readPath, toHexColor, type Label } from './measure';
import type { GraphData, GraphEdge, GraphNode, RenderedDiagram } from './render';
import type { MermaidToBoardResult } from './index';

const SHAPES: Record<string, GeometryShapes> = {
  rounded: BasicShapes.roundRectangle,
  roundedRect: BasicShapes.roundRectangle,
  event: BasicShapes.roundRectangle,
  stadium: FlowchartSymbols.terminal,
  pill: FlowchartSymbols.terminal,
  subroutine: FlowchartSymbols.predefinedProcess,
  'fr-rect': FlowchartSymbols.predefinedProcess,
  cylinder: FlowchartSymbols.database,
  cyl: FlowchartSymbols.database,
  'lin-cyl': FlowchartSymbols.database,
  'h-cyl': FlowchartSymbols.hardDisk,
  circle: BasicShapes.ellipse,
  circ: BasicShapes.ellipse,
  doublecircle: BasicShapes.ellipse,
  'dbl-circ': BasicShapes.ellipse,
  stateStart: BasicShapes.ellipse,
  stateEnd: BasicShapes.ellipse,
  'cross-circ': FlowchartSymbols.summingJunction,
  diamond: BasicShapes.diamond,
  diam: BasicShapes.diamond,
  question: BasicShapes.diamond,
  choice: BasicShapes.diamond,
  hexagon: FlowchartSymbols.preparation,
  hex: FlowchartSymbols.preparation,
  lean_right: BasicShapes.parallelogram,
  'lean-r': BasicShapes.parallelogram,
  trapezoid: BasicShapes.trapezoid,
  'trap-b': BasicShapes.trapezoid,
  inv_trapezoid: FlowchartSymbols.manualLoop,
  'trap-t': FlowchartSymbols.manualLoop,
  tri: BasicShapes.triangle,
  'flip-tri': FlowchartSymbols.merge,
  doc: FlowchartSymbols.document,
  docs: FlowchartSymbols.multiDocument,
  delay: FlowchartSymbols.delay,
  'sl-rect': FlowchartSymbols.manualInput,
  'bow-rect': FlowchartSymbols.storedData,
  'win-pane': FlowchartSymbols.internalStorage,
  'curv-trap': FlowchartSymbols.display,
  cloud: BasicShapes.cloud,
};

const SOLID_SHAPES = new Set(['stateStart', 'fork', 'join', 'forkJoin', 'f-circ']);
const RINGED_SHAPES = new Set(['doublecircle', 'dbl-circ', 'stateEnd']);

const MARKERS: Record<string, ArrowLineMarkerType> = {
  arrow_point: ArrowLineMarkerType.arrow,
  arrow_barb: ArrowLineMarkerType.arrow,
  dependency: ArrowLineMarkerType.openTriangle,
  extension: ArrowLineMarkerType.hollowTriangle,
  requirement_arrow: ArrowLineMarkerType.openTriangle,
};

/** Line ends Plait has no marker for, drawn as small shapes instead. */
const CAPS: Record<string, { kind: GeometryShapes; length: number; height: number; fill: string }> = {
  composition: { kind: BasicShapes.diamond, length: 18, height: 12, fill: INK },
  aggregation: { kind: BasicShapes.diamond, length: 18, height: 12, fill: FILLS.surface },
  lollipop: { kind: BasicShapes.ellipse, length: 12, height: 12, fill: FILLS.surface },
  arrow_circle: { kind: BasicShapes.ellipse, length: 9, height: 9, fill: INK },
};

/** Line ends made of strokes, as distances along the line. */
const STROKED_ENDS: Record<string, { bars?: number[]; ring?: number; foot?: number; cross?: number }> = {
  arrow_cross: { cross: 6 },
  only_one: { bars: [9, 15] },
  zero_or_one: { bars: [9], ring: 21 },
  one_or_more: { bars: [23], foot: 17 },
  zero_or_more: { ring: 29, foot: 17 },
};
const STROKE_REACH = 9;
const CROSS_REACH = 4;
const RING_SIZE = 12;

type Styles = Record<string, string>;

function parseStyles(...declarations: (string[] | undefined)[]): Styles {
  const styles: Styles = {};
  for (const declaration of declarations.flatMap((list) => list ?? []).flatMap((entry) => entry.split(';'))) {
    const [property, ...value] = declaration.split(':');
    if (value.length > 0) styles[property.trim()] = value.join(':').replace('!important', '').trim();
  }
  return styles;
}

function strokeOptions(styles: Styles): GeometryStyleOptions {
  const strokeColor = styles.stroke && toHexColor(styles.stroke);
  const strokeWidth = parseFloat(styles['stroke-width']);
  return {
    ...(strokeColor ? { strokeColor } : {}),
    ...(strokeWidth > 0 ? { strokeWidth } : {}),
    ...(styles['stroke-dasharray'] && !/^0\b/.test(styles['stroke-dasharray'])
      ? { strokeStyle: StrokeStyle.dashed }
      : {}),
  };
}

function shapeOptions(styles: Styles): GeometryStyleOptions {
  const fill = styles.fill && (toHexColor(styles.fill) ?? 'none');
  return { ...(fill ? { fill } : {}), ...strokeOptions(styles) };
}

function tint(label: Label | null, styles: Styles): Label | null {
  const color = styles.color && toHexColor(styles.color);
  if (!label || !color) return label;
  return { ...label, leaves: label.leaves.map((leaf) => ({ ...leaf, color })) };
}

function inset({ x, y, width, height }: RectangleClient, by: number): RectangleClient {
  return { x: x + by, y: y + by, width: width - by * 2, height: height - by * 2 };
}

function alongLine(points: Point[], distance: number): { point: Point; direction: Point } {
  let remaining = distance;
  for (let index = 1; index < points.length; index++) {
    const [x1, y1] = points[index - 1];
    const [x2, y2] = points[index];
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length === 0) continue;
    const direction: Point = [(x2 - x1) / length, (y2 - y1) / length];
    if (remaining <= length || index === points.length - 1) {
      return { point: [x1 + direction[0] * remaining, y1 + direction[1] * remaining], direction };
    }
    remaining -= length;
  }
  return { point: points[0], direction: [1, 0] };
}

function positionOnLine(points: Point[], [x, y]: Point): number {
  let travelled = 0;
  let best = { distance: Infinity, at: 0 };
  for (let index = 1; index < points.length; index++) {
    const [x1, y1] = points[index - 1];
    const [x2, y2] = points[index];
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length === 0) continue;
    const ratio = Math.min(1, Math.max(0, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / length ** 2));
    const distance = Math.hypot(x1 + (x2 - x1) * ratio - x, y1 + (y2 - y1) * ratio - y);
    if (distance < best.distance) best = { distance, at: travelled + length * ratio };
    travelled += length;
  }
  return travelled > 0 ? best.at / travelled : 0.5;
}

export function lineEnd(points: Point[], type: string | undefined): { marker: ArrowLineMarkerType; extras: PlaitElement[] } {
  const marker = MARKERS[type ?? ''] ?? ArrowLineMarkerType.none;
  const cap = CAPS[type ?? ''];
  if (cap) {
    const { point, direction } = alongLine(points, cap.length / 2);
    const rect = {
      x: point[0] - cap.length / 2,
      y: point[1] - cap.height / 2,
      width: cap.length,
      height: cap.height,
    };
    const element = shape(cap.kind, rect, { fill: cap.fill });
    element.angle = Math.atan2(direction[1], direction[0]);
    return { marker, extras: [element] };
  }

  const strokes = STROKED_ENDS[type ?? ''];
  return { marker, extras: strokes ? drawStrokedEnd(points, strokes) : [] };
}

function drawStrokedEnd(points: Point[], { bars = [], ring, foot, cross }: (typeof STROKED_ENDS)[string]): PlaitElement[] {
  const [startX, startY] = points[0];
  const { point: [aheadX, aheadY] } = alongLine(points, STROKE_REACH * 2);
  const length = Math.hypot(aheadX - startX, aheadY - startY) || 1;
  const [dx, dy] = [(aheadX - startX) / length, (aheadY - startY) / length];
  const at = (along: number, across: number): Point => [startX + dx * along - dy * across, startY + dy * along + dx * across];
  const sides = [-1, 1];

  const parts: PlaitElement[] = bars.map((bar) => line([at(bar, -STROKE_REACH), at(bar, STROKE_REACH)]));
  if (foot) parts.push(...sides.map((side) => line([at(foot, 0), at(0, side * STROKE_REACH)])));
  if (cross) {
    parts.push(...sides.map((side) => line([at(cross - CROSS_REACH, -side * CROSS_REACH), at(cross + CROSS_REACH, side * CROSS_REACH)])));
  }
  if (ring) {
    const [x, y] = at(ring, 0);
    parts.push(shape(BasicShapes.ellipse, { x: x - RING_SIZE / 2, y: y - RING_SIZE / 2, width: RING_SIZE, height: RING_SIZE }));
  }
  return parts;
}

function findById<T extends Element>(svg: SVGSVGElement, attribute: string, value: string): T | null {
  return svg.querySelector<T>(`[${attribute}="${CSS.escape(value)}"]`);
}

function findNodeElement(svg: SVGSVGElement, node: GraphNode): SVGGraphicsElement | null {
  const byId = findById<SVGGraphicsElement>(svg, 'id', node.domId ?? node.id);
  if (byId) return byId;
  // Class and state renderers renumber DOM ids between parsing and drawing.
  const stem = (node.domId ?? node.id).replace(/-\d+$/, '');
  const numbered = new RegExp(`^${stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-\\d+$`);
  return [...svg.querySelectorAll<SVGGraphicsElement>('g.node')].find((element) => numbered.test(element.id)) ?? null;
}

function readEdgePath(svg: SVGSVGElement, edge: GraphEdge): { points: Point[]; curved: boolean } | null {
  const path = findById<SVGPathElement>(svg, 'data-id', edge.id);
  if (path) return readPath(svg, path);
  const loop = ['1', 'mid', '2'].map((part) =>
    findById<SVGPathElement>(svg, 'data-id', `${edge.start}-cyclic-special-${part}`),
  );
  if (loop.some((part) => !part)) return null;
  const pieces = loop.map((part) => readPath(svg, part!).points);
  return { points: [...pieces[0].slice(0, -1), ...pieces[1].slice(0, -1), ...pieces[2]], curved: true };
}

export function convertGraph({ svg, type }: RenderedDiagram, graph: GraphData): MermaidToBoardResult {
  const warnings: string[] = [];
  const clusters: PlaitElement[] = [];
  const nodes: PlaitElement[] = [];
  const edges: PlaitElement[] = [];
  const groups = new Map<string, PlaitGroup>();
  const nodeGroups: PlaitGroup[] = [];
  const anchors = new Map<string, PlaitGeometry>();
  const parentOf = new Map(graph.nodes.map((node) => [node.id, node.parentId]));

  const depthOf = (id?: string): number => (id ? 1 + depthOf(parentOf.get(id)) : 0);
  const clusterNodes = graph.nodes.filter((node) => node.isGroup && node.shape !== 'noteGroup').sort((a, b) => depthOf(a.id) - depthOf(b.id));

  for (const cluster of clusterNodes) {
    const element = svg.querySelector<SVGGraphicsElement>(`g.cluster[id="${CSS.escape(cluster.id)}"], g.statediagram-cluster[id="${CSS.escape(cluster.id)}"]`);
    const outline = element?.querySelector<SVGGraphicsElement>('rect, path, polygon');
    if (!element || !outline) {
      warnings.push(`Group "${cluster.id}" could not be placed`);
      continue;
    }
    const styles = parseStyles(cluster.cssCompiledStyles, cluster.cssStyles);
    const box = shape(BasicShapes.rectangle, measureShape(svg, outline), {
      fill: FILLS.mutedSurface,
      strokeWidth: HAIRLINE,
      ...shapeOptions(styles),
    });
    const titleElement = element.querySelector('.cluster-label');
    const title = tint(titleElement && readLabel(svg, titleElement), styles);
    const members: PlaitElement[] = title ? [box, textBlock(title)] : [box];
    clusters.push(...members);
    anchors.set(cluster.id, box);
    groups.set(cluster.id, group(members, groups.get(cluster.parentId ?? '')));
  }

  for (const node of graph.nodes) {
    if (node.isGroup) continue;
    const element = findNodeElement(svg, node);
    if (!element) {
      warnings.push(`Node "${node.id}" could not be placed`);
      continue;
    }
    const parent = groups.get(node.parentId ?? '');
    const { anchor, parts } = convertNode(svg, element, node, type);
    if (parts.length === 1) {
      if (parent) anchor.groupId = parent.id;
    } else {
      nodeGroups.push(group(parts, parent));
    }
    anchors.set(node.id, anchor);
    nodes.push(...parts);
  }

  for (const edge of graph.edges) {
    if (edge.thickness === 'invisible') continue;
    const path = readEdgePath(svg, edge);
    if (!path) {
      warnings.push(`Connection "${edge.start}" to "${edge.end}" could not be placed`);
      continue;
    }
    const parts = convertEdge(svg, edge, path, anchors);
    const parentId = parentOf.get(edge.start ?? '');
    const parent = parentId && parentId === parentOf.get(edge.end ?? '') ? groups.get(parentId) : undefined;
    if (parent) for (const part of parts) part.groupId = parent.id;
    edges.push(...parts);
  }

  const terminals = [...svg.querySelectorAll('.edgeTerminals')].flatMap((element) => {
    const label = readLabel(svg, element);
    return label ? [textBlock(label)] : [];
  });

  return {
    elements: [...clusters, ...edges.filter(isLine), ...nodes, ...edges.filter((e) => !isLine(e)), ...terminals, ...groups.values(), ...nodeGroups],
    warnings,
  };
}

function isLine(element: PlaitElement): boolean {
  return element.type === 'arrow-line';
}

function convertNode(
  svg: SVGSVGElement,
  element: SVGGraphicsElement,
  node: GraphNode,
  diagramType: string,
): { anchor: PlaitGeometry; parts: PlaitElement[] } {
  const styles = parseStyles(node.cssCompiledStyles, node.cssStyles);
  const outline = element.querySelector<SVGGraphicsElement>(':scope > :not(.label, title)') ?? element;
  const rect = measureShape(svg, outline);
  const dividers = [...element.querySelectorAll<SVGGraphicsElement>('.divider')];
  const labels = [...element.querySelectorAll('.label')].flatMap((label) => {
    const read = tint(readLabel(svg, label), styles);
    return read ? [read] : [];
  });

  const kind = node.shape ?? 'rect';
  const isRounded = Number(outline.getAttribute('rx')) > 0 && diagramType.startsWith('state');
  const isNote = kind === 'note';
  const boardShape = SHAPES[kind] ?? (isRounded ? BasicShapes.roundRectangle : BasicShapes.rectangle);
  const options: GeometryStyleOptions = {
    ...(isNote ? { fill: FILLS.noteSurface } : {}),
    ...(SOLID_SHAPES.has(kind) ? { fill: INK } : {}),
    ...shapeOptions(styles),
  };

  if (labels.length <= 1 && dividers.length === 0) {
    if (!RINGED_SHAPES.has(kind)) {
      const anchor = shape(boardShape, rect, options, labels[0]);
      return { anchor, parts: [anchor] };
    }
    const anchor = shape(boardShape, rect, options);
    const inner = shape(boardShape, inset(rect, 4), kind === 'stateEnd' ? { ...options, fill: INK } : options, labels[0]);
    return { anchor, parts: [anchor, inner] };
  }

  const anchor = shape(boardShape, rect, options);
  const rows = [...element.querySelectorAll<SVGGraphicsElement>('.row-rect-odd, .row-rect-even')].slice(1);
  const rules = [
    ...dividers.map((divider) => measureShape(svg, divider)),
    ...rows.map((row) => ({ ...measureShape(svg, row), height: 0 })),
  ].map(({ x, y, width, height }) =>
    line([[x, y], [x + width, y + height]], {
      strokeWidth: HAIRLINE,
      ...(options.strokeColor ? { strokeColor: options.strokeColor } : {}),
    }),
  );
  return { anchor, parts: [anchor, ...rules, ...labels.map(textBlock)] };
}

function convertEdge(
  svg: SVGSVGElement,
  edge: GraphEdge,
  { points, curved }: { points: Point[]; curved: boolean },
  anchors: Map<string, PlaitGeometry>,
): PlaitElement[] {
  const reversed = [...points].reverse();
  const start = lineEnd(points, edge.arrowTypeStart);
  const end = lineEnd(reversed, edge.arrowTypeEnd);
  const labelElement = svg.querySelector(`.edgeLabel .label[data-id="${CSS.escape(edge.id)}"]`)
    ?? svg.querySelector(`.edgeLabel .label[data-id="${CSS.escape(`${edge.start}-cyclic-special-mid`)}"]`);
  const styles = parseStyles(edge.cssCompiledStyles, edge.style);
  const label = tint(labelElement && readLabel(svg, labelElement), styles);
  const isThick = edge.thickness === 'thick';
  const pattern = edge.classes?.includes('note-edge') ? 'dashed' : edge.pattern;
  const strokeStyle = { dotted: StrokeStyle.dotted, dashed: StrokeStyle.dashed }[pattern ?? ''];

  return [
    line(points, {
      curved,
      source: attach(anchors.get(edge.start ?? ''), points[0], start.marker),
      target: attach(anchors.get(edge.end ?? ''), reversed[0], end.marker),
      texts: label ? [{ text: richText(label.leaves), position: positionOnLine(points, centerOf(label.rect)) }] : [],
      strokeWidth: isThick ? OUTLINE * 2 : OUTLINE,
      ...(strokeStyle ? { strokeStyle } : {}),
      ...strokeOptions(styles),
    }),
    ...start.extras,
    ...end.extras,
  ];
}
