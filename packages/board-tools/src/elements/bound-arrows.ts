import { depthFirstRecursion, type PlaitBoard, type PlaitElement } from '@plait/core';
import { PlaitDrawElement, type PlaitArrowLine } from '@plait/draw';

type Children = Pick<PlaitBoard, 'children'>;

const ENDS = ['source', 'target'] as const;

function addArrows(board: Children, elements: PlaitElement[], match: 'some' | 'every'): PlaitElement[] {
  const ids = new Set(elements.map(({ id }) => id));
  const arrows = board.children
    .filter(PlaitDrawElement.isArrowLine)
    .filter((arrow) => !ids.has(arrow.id) && ENDS[match]((end) => ids.has(arrow[end].boundId ?? '')));
  return [...elements, ...arrows];
}

export const withBoundArrows = (board: Children, elements: PlaitElement[]) => addArrows(board, elements, 'some');

export const withArrowsBetween = (board: PlaitBoard, elements: PlaitElement[]) => addArrows(board, elements, 'every');

export function detachMissingShapes(elements: PlaitElement[]): PlaitElement[] {
  const ids = new Set<string>();
  elements.forEach((element) => depthFirstRecursion(element, ({ id }) => void ids.add(id)));

  return elements.map((element) => {
    if (!PlaitDrawElement.isArrowLine(element)) return element;
    const missing = ENDS.filter((end) => element[end].boundId && !ids.has(element[end].boundId));
    if (missing.length === 0) return element;
    const detached = missing.map((end) => [end, { marker: element[end].marker }]);
    return { ...element, ...Object.fromEntries(detached) } as PlaitArrowLine;
  });
}
