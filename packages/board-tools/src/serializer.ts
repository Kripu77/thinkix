import { RectangleClient, type PlaitElement } from '@plait/core';
import { BasicShapes } from '@plait/draw';
import { Node, type Descendant } from 'slate';
import { getFrameRect, getVideo, isFrame, isLinkLeaf, readAddress } from '@thinkix/plait-utils';
import { STICKY_FILL_TO_COLOR } from '@thinkix/shared';
import { findIcon, ONLY_ICONS } from './drawing/icons';
import { getShapeName } from './drawing/shapes';
import { resolveLineEnds } from './connection-graph';
import { readOutline, walkParts, type Part } from './outline';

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
const ELEMENTS_PER_PAGE = 100;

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
  const body = { mind: element.data?.topic, line: element.texts?.[0]?.text }[getElementCategory(element)] ?? element.text;
  return Array.isArray(body?.children) ? body : undefined;
}

export function getImageUrl(element: PlaitElement): string | undefined {
  return element.type === 'image' ? element.url : element.data?.image?.url;
}

export function getElementText(element: PlaitElement): string {
  if (isFrame(element)) return element.name;
  const body = getTextBody(element);
  return body ? Node.string(body as unknown as Descendant).replace(ICON, '') : '';
}

function getLinkNote(element: PlaitElement): string {
  const url = readAddress(getTextBody(element)?.children.find(isLinkLeaf)?.url ?? '');
  return url ? ` link:${url}` : '';
}

function getAnnotations(element: PlaitElement, detail: Detail): string {
  const classId = element.metadata?.classId;
  const group = detail === 'full' && element.groupId;
  const { frameId } = element;
  return `${classId ? ` class:${classId}` : ''}${group ? ` group:${group}` : ''}${frameId ? ` frame:${frameId}` : ''}`;
}

function getTextFormatting(element: PlaitElement): string {
  const leaf = getTextBody(element)?.children.find(({ text }) => !ONLY_ICONS.test(text));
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

function getIcon(element: PlaitElement): string {
  const icon = getTextBody(element)?.children.map(({ text }) => findIcon(text)).find(Boolean);
  return icon ? ` icon:${icon}` : '';
}

function serializeGeometry(element: PlaitElement, detail: Detail): string {
  const category = getElementCategory(element);
  const alias = category === 'shape' ? ` ${getShapeName(element.shape) ?? element.shape}` : '';
  const stickyColor = category === 'sticky' ? ` color:${getStickyColor(element)}` : '';

  const formatting = detail === 'full' ? getTextFormatting(element) : '';
  const text = getElementText(element);
  return `${category}:${element.id}${alias}${text && ` ${JSON.stringify(text)}`}${getLinkNote(element)}${getPlace(element, detail)}${stickyColor}${getIcon(element)}${formatting}`;
}

function getPictureNote(element: PlaitElement): string {
  if (getVideo(element)) return ' with a video';
  return getImageUrl(element) ? ' with an image' : '';
}

const getMindLabel = (element: PlaitElement) =>
  `${JSON.stringify(getElementText(element) || 'Untitled')}${getPictureNote(element)}${getLinkNote(element)}`;

function serializeMindBranches(children: PlaitElement[] = [], depth = 2): string[] {
  return children.flatMap((child) => [
    `${'  '.repeat(depth)}- mind:${child.id} ${getMindLabel(child)}`,
    ...serializeMindBranches(child.children, depth + 1),
  ]);
}

function serializeMind(element: PlaitElement, detail: Detail): string {
  const label = getMindLabel(element);
  const childCount = element.children?.length ?? 0;
  const annotations = getAnnotations(element, detail);

  if (detail === 'summary') {
    return `mind:${element.id} ${label} children:${childCount}${annotations}`;
  }
  return [
    `mind:${element.id}${getPlace(element, detail)}${annotations}`,
    `  root: ${label}`,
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
    return `frame:${element.id} ${JSON.stringify(element.name)}${detail === 'full' ? size : ''}`;
  }

  switch (getElementCategory(element)) {
    case 'mind':
      return serializeMind(element, detail);
    case 'line': {
      const { sourceId, targetId } = resolveLineEnds(element, allElements);
      const ends = sourceId && targetId ? `id:${sourceId} -> id:${targetId}` : '(unconnected)';
      const label = getElementText(element);
      return `line:${element.id}${label && ` ${JSON.stringify(label)}`} ${ends}${annotations}`;
    }
    default:
      return `${element.type}:${element.id}${getPlace(element, detail)}${annotations}`;
  }
}

export function getElementName(element: PlaitElement): string {
  return getElementText(element).replace(/\s+/g, ' ').trim();
}

function getHeading({ element, parts }: Part): string {
  const [first] = parts;
  const isHeaded =
    first && getElementCategory(first.element) === 'text' && parts.every(({ rect }) => rect.x >= first.rect.x);
  return getElementName(element) || (isHeaded ? getElementName(first.element) : '');
}

function getRow({ row, inside }: Part): string {
  return row && row !== inside?.row ? ` row:${JSON.stringify(getElementName(row.element))}` : '';
}

export function serializeOutline(elements: PlaitElement[], page = 1): string {
  const summarize = (element: PlaitElement) => serializeElement(element, 'summary', elements);
  const lines = readOutline(elements).flatMap(({ parts, arrows }, drawing) =>
    [
      ...[...walkParts(parts)].map(({ part, depth }) => '  '.repeat(depth) + summarize(part.element) + getRow(part)),
      ...arrows.map(({ element }) => summarize(element)),
    ].map((line) => ({ line, drawing })),
  );

  const end = page * ELEMENTS_PER_PAGE;
  const drawings = Map.groupBy(lines.slice(end - ELEMENTS_PER_PAGE, end), ({ drawing }) => drawing);
  const listed = [...drawings.values()].map((shown) => shown.map(({ line }) => line).join('\n'));
  if (lines.length > end) listed.push(`... (${lines.length - end} more elements: ls --page ${page + 1})`);
  return listed.join('\n\n');
}

export function serializeWithPlace(
  targets: PlaitElement[],
  allElements: PlaitElement[],
  detail: Detail = 'summary',
): string[] {
  const placed = readOutline(allElements).flatMap(({ parts }) => [...walkParts(parts)].map(({ part }) => part));
  return targets.map((element) => {
    const part = placed.find((other) => other.element === element);
    const serialized = serializeElement(element, detail, allElements) + (part ? getRow(part) : '');
    if (!part?.inside) return serialized;
    const { inside } = part;
    const heading = getHeading(inside);
    return `${serialized}\n  in ${getElementCategory(inside.element)}:${inside.element.id}${heading && ` ${JSON.stringify(heading)}`}`;
  });
}
