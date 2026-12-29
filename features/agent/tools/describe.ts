import { RectangleClient, type PlaitElement } from '@plait/core';
import { isFrame } from '@thinkix/frames';
import { pluralize } from './commands/command';
import { getElementCategory, getElementText } from './serializer';

const DIAGRAM_GAP = 80;
const MAX_NAME_LENGTH = 48;

const NOUNS: Record<string, string> = {
  mind: 'mind map',
  sticky: 'note',
  text: 'label',
  shape: 'shape',
  line: 'line',
  image: 'image',
  frame: 'frame',
};

const listWords = new Intl.ListFormat('en');

export function describeElements(elements: PlaitElement[]): string {
  const name = elements.length === 1 ? getElementText(elements[0]).replace(/\s+/g, ' ').trim() : '';
  if (name) return `“${name.length > MAX_NAME_LENGTH ? `${name.slice(0, MAX_NAME_LENGTH)}…` : name}”`;

  const byNoun = Map.groupBy(elements, (element) => NOUNS[getElementCategory(element)] ?? 'item');
  return listWords.format([...byNoun].map(([noun, group]) => pluralize(group.length, noun)));
}

interface Cluster {
  rect: RectangleClient;
  elements: PlaitElement[];
}

function isNear(a: RectangleClient, b: RectangleClient): boolean {
  return (
    a.x - DIAGRAM_GAP < b.x + b.width &&
    b.x - DIAGRAM_GAP < a.x + a.width &&
    a.y - DIAGRAM_GAP < b.y + b.height &&
    b.y - DIAGRAM_GAP < a.y + a.height
  );
}

function clusterByDistance(elements: PlaitElement[]): Cluster[] {
  let clusters: Cluster[] = [];
  for (const element of elements) {
    let cluster = { rect: RectangleClient.getRectangleByPoints(element.points ?? []), elements: [element] };
    let near = clusters.filter(({ rect }) => isNear(rect, cluster.rect));
    while (near.length > 0) {
      const merged = [...near, cluster];
      clusters = clusters.filter((other) => !near.includes(other));
      cluster = {
        rect: RectangleClient.getBoundingRectangle(merged.map(({ rect }) => rect)),
        elements: merged.flatMap((part) => part.elements),
      };
      near = clusters.filter(({ rect }) => isNear(rect, cluster.rect));
    }
    clusters.push(cluster);
  }
  return clusters;
}

export function describeBoard(elements: PlaitElement[]): string {
  const minds = elements.filter((element) => getElementCategory(element) === 'mind');
  // A frame reaches over everything in it, which would make one cluster of it all.
  const frames = elements.filter(isFrame);
  const clusters = clusterByDistance(elements.filter((element) => !minds.includes(element) && !isFrame(element)));
  const [diagrams, loose] = [true, false].map((isDiagram) =>
    clusters.filter((cluster) => cluster.elements.some((element) => getElementCategory(element) === 'line') === isDiagram),
  );
  const others = [...frames, ...minds, ...loose.flatMap((cluster) => cluster.elements)];
  const parts = [];
  if (diagrams.length > 0) parts.push(pluralize(diagrams.length, 'diagram'));
  if (others.length > 0) parts.push(describeElements(others));
  return listWords.format(parts);
}
