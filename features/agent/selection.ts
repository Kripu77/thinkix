import { getRectangleByElements, type PlaitBoard, type PlaitElement } from '@plait/core';
import type { BoardContext } from '@thinkix/ai';
import { MAX_SELECTION_LENGTH } from '@thinkix/ai/models';
import { findElement } from './tools/element-tree';
import { serializeWithDiagram } from './tools/serializer';

/** Selecting the frame of a group means everything inside it too. */
function withContents(board: PlaitBoard, elements: PlaitElement[]): PlaitElement[] {
  const area = getRectangleByElements(board, elements, true);
  const inside = board.children.filter((element) => {
    if (elements.includes(element)) return true;
    const { x, y, width, height } = getRectangleByElements(board, [element], true);
    return x >= area.x && y >= area.y && x + width <= area.x + area.width && y + height <= area.y + area.height;
  });
  return [...new Set([...inside, ...elements])];
}

export function describeSelection(board: PlaitBoard, ids: string[]): BoardContext['selection'] {
  const picked = ids.flatMap((id) => findElement(board.children, id)?.element ?? []);
  if (picked.length === 0) return undefined;
  const elements = withContents(board, picked);
  const text = serializeWithDiagram(elements, board.children).join('\n');
  return { count: elements.length, text: text.slice(0, MAX_SELECTION_LENGTH) };
}
