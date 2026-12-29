import { RectangleClient, type PlaitElement } from '@plait/core';
import { BasicShapes } from '@plait/draw';
import { Node, type Descendant } from 'slate';
import { STICKY_FILL_TO_COLOR } from '@/shared/constants';
import { getShapeName } from '../drawing/shapes';
import { detectDiagrams, resolveLineEnds } from './connection-graph';

type Detail = 'summary' | 'full';

export interface TextLeaf {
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

const ELEMENT_REFERENCE_PREFIXES = new Set([
  'shape',
  'sticky',
  'text',
  'mind',
  'mindmap',
  'mind_child',
  'line',
  'image',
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
  const body = { mind: element.data?.topic, line: element.texts?.[0]?.text }[getElementCategory(element)] ?? element.text;
  return Array.isArray(body?.children) ? body : undefined;
}

export function getElementText(element: PlaitElement): string {
  const body = getTextBody(element);
  return body ? Node.string(body as unknown as Descendant).replace(ICON, '') : '';
}

function pluralize(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

function getAnnotations(element: PlaitElement, detail: Detail): string {
  const classId = element.metadata?.classId;
  const group = detail === 'full' && element.groupId;
  return `${classId ? ` class:${classId}` : ''}${group ? ` group:${group}` : ''}`;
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

function getPlace({ points }: PlaitElement, detail: Detail): string {
  if (detail === 'summary' || !points?.length) return '';
  const { x, y, width, height } = RectangleClient.getRectangleByPoints(points);
  const size = points.length > 1 ? ` size ${Math.round(width)}x${Math.round(height)}` : '';
  return ` at ${Math.round(x)},${Math.round(y)}${size}`;
}

function serializeGeometry(element: PlaitElement, detail: Detail): string {
  const category = getElementCategory(element);
  const alias = category === 'shape' ? ` ${getShapeName(element.shape) ?? element.shape}` : '';
  const stickyColor = category === 'sticky' ? ` color:${getStickyColor(element)}` : '';

  const formatting = detail === 'full' ? getTextFormatting(element) : '';
  return `${category}:${element.id}${alias} "${getElementText(element)}"${getPlace(element, detail)}${stickyColor}${formatting}`;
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
    `mind:${element.id}${getPlace(element, detail)}${annotations}`,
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

  switch (getElementCategory(element)) {
    case 'mind':
      return serializeMind(element, detail);
    case 'line': {
      const { sourceId, targetId } = resolveLineEnds(element, allElements);
      const ends = sourceId && targetId ? `id:${sourceId} -> id:${targetId}` : '(unconnected)';
      const label = getElementText(element);
      return `line:${element.id}${label && ` "${label}"`} ${ends}${annotations}`;
    }
    default:
      return `${element.type}:${element.id}${getPlace(element, detail)}${annotations}`;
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
