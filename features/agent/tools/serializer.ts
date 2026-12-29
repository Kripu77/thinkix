import type { PlaitElement } from '@plait/core';
import { BasicShapes } from '@plait/draw';
import { Node, type Descendant } from 'slate';
import { getFrameRect, isFrame } from '@thinkix/plait-utils';
import { STICKY_FILL_TO_COLOR } from '@/shared/constants';
import { detectDiagrams, resolveLineEnds } from './connection-graph';

type Detail = 'summary' | 'full';

interface TextLeaf {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underlined?: boolean;
  strike?: boolean;
  color?: string;
  'font-size'?: string | number;
}

export interface TextBody {
  children: TextLeaf[];
  autoSize?: boolean;
}

const ICON = /[\ue000-\uf8ff]\u2002?/g;
const MAX_LISTED_ELEMENTS = 100;

const SHAPE_ALIASES: Record<string, string> = {
  [BasicShapes.rectangle]: 'rect',
  [BasicShapes.roundRectangle]: 'roundRect',
};

const ELEMENT_REFERENCE_PREFIXES = new Set([
  'shape',
  'sticky',
  'text',
  'mind',
  'mindmap',
  'mind_child',
  'line',
  'image',
  'frame',
]);

export function normalizeElementReference(reference: string): string {
  const colonIndex = reference.indexOf(':');
  return ELEMENT_REFERENCE_PREFIXES.has(reference.slice(0, Math.max(colonIndex, 0)))
    ? reference.slice(colonIndex + 1)
    : reference;
}

export function getElementCategory(element: PlaitElement): string {
  switch (element.type) {
    case 'geometry':
      if (element.shape === BasicShapes.text) return 'text';
      return getStickyColor(element) ? 'sticky' : 'shape';
    case 'mindmap':
    case 'mind_child':
      return 'mind';
    case 'arrow-line':
    case 'vector-line':
      return 'line';
    default:
      return element.type || 'unknown';
  }
}

function getStickyColor(element: PlaitElement): string | undefined {
  return element.shape === BasicShapes.rectangle
    ? STICKY_FILL_TO_COLOR[element.fill?.toLowerCase()]
    : undefined;
}

export function getTextBody(element: PlaitElement): TextBody | undefined {
  const body = getElementCategory(element) === 'mind' ? element.data?.topic : element.text;
  return Array.isArray(body?.children) ? body : undefined;
}

export function getElementText(element: PlaitElement): string {
  if (isFrame(element)) return element.name;
  const body = getTextBody(element);
  return body ? Node.string(body as unknown as Descendant).replace(ICON, '') : '';
}

function pluralize(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

function getAnnotations(element: PlaitElement, detail: Detail): string {
  const classId = element.metadata?.classId;
  const group = detail === 'full' && element.groupId;
  const { frameId } = element;
  return `${classId ? ` class:${classId}` : ''}${group ? ` group:${group}` : ''}${frameId ? ` frame:${frameId}` : ''}`;
}

function getTextFormatting(element: PlaitElement): string {
  const leaf = getTextBody(element)?.children[0];
  if (!leaf) return '';
  return [
    leaf.bold && 'bold',
    leaf.italic && 'italic',
    leaf.underlined && 'underline',
    leaf.strike && 'strike',
    leaf.color && `textColor:${leaf.color}`,
    leaf['font-size'] && `fontSize:${leaf['font-size']}`,
  ]
    .filter(Boolean)
    .map((mark) => ` ${mark}`)
    .join('');
}

function serializeGeometry(element: PlaitElement, detail: Detail): string {
  const category = getElementCategory(element);
  const isShape = category === 'shape';
  const alias = isShape ? ` ${SHAPE_ALIASES[element.shape] ?? element.shape ?? 'rect'}` : '';
  const stickyColor = category === 'sticky' ? ` color:${getStickyColor(element)}` : '';

  let layout = '';
  if (detail === 'full') {
    const [[x1, y1], [x2, y2]] = element.points ?? [[0, 0], [0, 0]];
    layout = ` at ${Math.round(Math.min(x1, x2))},${Math.round(Math.min(y1, y2))}`;
    if (isShape) {
      layout += ` size ${Math.round(Math.abs(x2 - x1))}x${Math.round(Math.abs(y2 - y1))}`;
    }
  }

  const formatting = detail === 'full' ? getTextFormatting(element) : '';
  return `${category}:${element.id}${alias} "${getElementText(element)}"${layout}${stickyColor}${formatting}`;
}

function serializeMindBranches(children: PlaitElement[] = [], depth = 2): string[] {
  return children.flatMap((child) => [
    `${'  '.repeat(depth)}- mind:${child.id} "${getElementText(child) || 'Untitled'}"`,
    ...serializeMindBranches(child.children, depth + 1),
  ]);
}

function serializeMind(element: PlaitElement, detail: Detail): string {
  const text = getElementText(element) || 'Untitled';
  const childCount = element.children?.length ?? 0;
  const annotations = getAnnotations(element, detail);

  if (detail === 'summary') {
    return `mind:${element.id} "${text}" children:${childCount}${annotations}`;
  }
  return [
    `mind:${element.id}${annotations}`,
    `  root: "${text}"`,
    ...(childCount > 0 ? [`  children: ${childCount}`] : []),
    ...serializeMindBranches(element.children),
  ].join('\n');
}

export function serializeElement(
  element: PlaitElement,
  detail: Detail,
  allElements: PlaitElement[],
): string {
  const annotations = getAnnotations(element, detail);

  if (element.type === 'geometry') {
    return `${serializeGeometry(element, detail)}${annotations}`;
  }

  if (isFrame(element)) {
    const { x, y, width, height } = getFrameRect(element);
    const size = ` at ${Math.round(x)},${Math.round(y)} size ${Math.round(width)}x${Math.round(height)}`;
    return `frame:${element.id} "${element.name}"${detail === 'full' ? size : ''}`;
  }

  switch (getElementCategory(element)) {
    case 'mind':
      return serializeMind(element, detail);
    case 'line': {
      const { sourceId, targetId } = resolveLineEnds(element, allElements);
      const ends = sourceId && targetId ? `id:${sourceId} -> id:${targetId}` : '(unconnected)';
      return `line:${element.id} ${ends}${annotations}`;
    }
    default:
      return `${element.type}:${element.id}${annotations}`;
  }
}

interface GroupedElements {
  diagrams: Array<{
    id: string;
    shapes: PlaitElement[];
    lines: PlaitElement[];
    other: PlaitElement[];
  }>;
  standalone: PlaitElement[];
  minds: PlaitElement[];
}

export function groupElementsByDiagram(elements: PlaitElement[]): GroupedElements {
  const diagrams: GroupedElements['diagrams'] = [];
  const diagramByElementId = new Map<string, GroupedElements['diagrams'][number]>();
  for (const { id, elementIds } of detectDiagrams(elements)) {
    const diagram = { id, shapes: [], lines: [], other: [] };
    diagrams.push(diagram);
    elementIds.forEach((elementId) => diagramByElementId.set(elementId, diagram));
  }

  const grouped: GroupedElements = { diagrams, standalone: [], minds: [] };
  for (const element of elements) {
    const category = getElementCategory(element);
    const diagram = diagramByElementId.get(element.id);
    if (category === 'mind') grouped.minds.push(element);
    else if (!diagram) grouped.standalone.push(element);
    else if (category === 'shape' || category === 'text') diagram.shapes.push(element);
    else if (category === 'line') diagram.lines.push(element);
    else diagram.other.push(element);
  }

  grouped.diagrams = diagrams.filter(
    ({ shapes, lines, other }) => shapes.length + lines.length + other.length > 0,
  );
  return grouped;
}

export function describeDiagram(shapeCount: number, lineCount: number): string {
  return `${pluralize(shapeCount, 'shape')}, ${pluralize(lineCount, 'line')}`;
}

export function serializeElementsGrouped(elements: PlaitElement[]): string {
  const { diagrams, standalone, minds } = groupElementsByDiagram(elements);
  const output: string[] = [];
  let remaining = MAX_LISTED_ELEMENTS;

  const list = (group: PlaitElement[], indent = '') => {
    const listed = group.slice(0, remaining);
    remaining -= listed.length;
    output.push(
      ...listed.map((element) => indent + serializeElement(element, 'summary', elements)),
    );
  };

  for (const { id, shapes, lines, other } of diagrams) {
    if (remaining === 0) break;
    output.push(`diagram:${id} (${describeDiagram(shapes.length, lines.length)})`);
    for (const [name, group] of Object.entries({ shapes, lines, other })) {
      if (group.length === 0 || remaining === 0) continue;
      output.push(`  ${name}:`);
      list(group, '    ');
    }
  }
  list(standalone);
  list(minds);

  const hiddenCount = elements.length - (MAX_LISTED_ELEMENTS - remaining);
  if (hiddenCount > 0) output.push(`... (${hiddenCount} more elements)`);
  return output.join('\n');
}

function createDiagramLabels(elements: PlaitElement[]): Map<string, string> {
  const elementById = new Map(elements.map((element) => [element.id, element]));
  const labels = new Map<string, string>();

  for (const { id, elementIds } of detectDiagrams(elements)) {
    const types = [...elementIds].map((elementId) => elementById.get(elementId)?.type);
    const shapeCount = types.filter((type) => type === 'geometry').length;
    const lineCount = types.filter((type) => type === 'arrow-line').length;
    const label = `in diagram:${id} (${describeDiagram(shapeCount, lineCount)})`;
    elementIds.forEach((elementId) => labels.set(elementId, label));
  }
  return labels;
}

export function serializeWithDiagram(
  targets: PlaitElement[],
  allElements: PlaitElement[],
  detail: Detail = 'summary',
): string[] {
  const labels = createDiagramLabels(allElements);
  return targets.map((element) => {
    const label = labels.get(element.id);
    const serialized = serializeElement(element, detail, allElements);
    return label ? `${serialized}\n  ${label}` : serialized;
  });
}
