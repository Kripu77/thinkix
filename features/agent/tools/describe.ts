import type { PlaitElement } from '@plait/core';
import { pluralize } from './commands/command';
import { readOutline, walkParts, type Drawing } from './outline';
import { getElementCategory, getElementName, getTextBody } from './serializer';

const MAX_NAME_LENGTH = 48;
const MAX_TITLES = 3;

const NOUNS: Record<string, string> = {
  mind: 'mind map',
  sticky: 'note',
  text: 'label',
  shape: 'shape',
  line: 'line',
  image: 'image',
};

const listWords = new Intl.ListFormat('en');

function countElements(elements: PlaitElement[]): string[] {
  const byNoun = Map.groupBy(elements, (element) => NOUNS[getElementCategory(element)] ?? 'item');
  return [...byNoun].map(([noun, group]) => pluralize(group.length, noun));
}

/** What people would call these elements. Never an id. */
export function describeElements(elements: PlaitElement[]): string {
  const name = elements.length === 1 ? getElementName(elements[0]) : '';
  if (name) return `“${name.length > MAX_NAME_LENGTH ? `${name.slice(0, MAX_NAME_LENGTH)}…` : name}”`;

  return listWords.format(countElements(elements));
}

const isLabel = (element: PlaitElement) => getElementCategory(element) === 'text';
const getLeaves = (element: PlaitElement) => getTextBody(element)?.children ?? [];
const getFontSize = (element: PlaitElement) =>
  Math.max(0, ...getLeaves(element).map((leaf) => Number(leaf['font-size'] ?? 0)));

/** The label a drawing starts with, when it is bold or written larger than every other label. */
function getTitle({ parts }: Drawing): PlaitElement | undefined {
  const [{ element }] = parts;
  if (!isLabel(element) || parts.length === 1) return undefined;
  const labels = [...walkParts(parts)].map(({ part }) => part.element).filter(isLabel);
  const isLargest = labels.every((other) => other === element || getFontSize(other) < getFontSize(element));
  return isLargest || getLeaves(element).some(({ bold }) => bold) ? element : undefined;
}

/** A drawing goes by its title. Only what has none is counted. */
export function describeBoard(elements: PlaitElement[]): string {
  const drawings = readOutline(elements).filter(({ parts }) => parts.length > 0);
  const titles = drawings.flatMap((drawing) => getTitle(drawing) ?? []);
  const untitled = drawings.filter((drawing) => !getTitle(drawing));
  const diagrams = untitled.filter(({ arrows }) => arrows.length > 0);
  const loose = untitled
    .filter((drawing) => !diagrams.includes(drawing))
    .flatMap(({ parts }) => [...walkParts(parts)].map(({ part }) => part.element));

  const names = titles.slice(0, MAX_TITLES).map((title) => describeElements([title]));
  if (titles.length > MAX_TITLES) names.push(`${titles.length - MAX_TITLES} more`);
  if (diagrams.length > 0) names.push(pluralize(diagrams.length, 'diagram'));
  names.push(...(loose.length === 1 ? [describeElements(loose)] : countElements(loose)));
  return listWords.format(names);
}
