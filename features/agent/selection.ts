import { getRectangleByElements, type PlaitBoard, type PlaitElement } from '@plait/core';
import type { BoardContext } from '@thinkix/ai';
import { MAX_SELECTION_LENGTH } from '@thinkix/ai/models';
import { findElement } from '@thinkix/board-tools/element-tree';
import { contains } from '@thinkix/board-tools/outline';
import { serializeWithPlace } from '@thinkix/board-tools/serializer';

function withContents(board: PlaitBoard, elements: PlaitElement[]): PlaitElement[] {
  const area = getRectangleByElements(board, elements, true);
  const inside = board.children.filter((element) => {
    if (elements.includes(element)) return true;
    return contains(area, getRectangleByElements(board, [element], true));
  });
  return [...new Set([...inside, ...elements])];
}

export function describeSelection(board: PlaitBoard, ids: string[]): BoardContext['selection'] {
  const picked = ids.flatMap((id) => findElement(board.children, id)?.element ?? []);
  if (picked.length === 0) return undefined;
  const elements = withContents(board, picked);
  const text = serializeWithPlace(elements, board.children).join('\n');
  return { count: elements.length, text: text.slice(0, MAX_SELECTION_LENGTH) };
}
