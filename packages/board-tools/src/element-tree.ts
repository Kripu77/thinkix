import type { PlaitElement } from '@plait/core';
import { normalizeElementReference } from './serializer';

export interface ElementMatch {
  element: PlaitElement;
  path: number[];
}

export function* walkElements(
  elements: PlaitElement[],
  parentPath: number[] = [],
): Generator<ElementMatch> {
  for (const [index, element] of elements.entries()) {
    const path = [...parentPath, index];
    yield { element, path };
    if (Array.isArray(element.children)) yield* walkElements(element.children, path);
  }
}

export function findElement(elements: PlaitElement[], reference: string): ElementMatch | null {
  const id = normalizeElementReference(reference);
  for (const match of walkElements(elements)) {
    if (match.element.id === id) return match;
  }
  return null;
}
