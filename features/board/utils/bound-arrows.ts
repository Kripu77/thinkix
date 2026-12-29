import { depthFirstRecursion, type PlaitBoard, type PlaitElement } from '@plait/core';
import { PlaitDrawElement, type PlaitArrowLine } from '@plait/draw';

const ENDS = ['source', 'target'] as const;

// Plait throws while drawing an arrow whose shape is gone, so the arrows have to go with it.
export function withBoundArrows(board: PlaitBoard, elements: PlaitElement[]): PlaitElement[] {
  const ids = new Set(elements.map(({ id }) => id));
  const arrows = board.children.filter(
    (element) =>
      !ids.has(element.id) &&
      PlaitDrawElement.isArrowLine(element) &&
      ENDS.some((end) => ids.has(element[end].boundId ?? '')),
  );
  return [...elements, ...arrows];
}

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
