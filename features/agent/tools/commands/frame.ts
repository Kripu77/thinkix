import { getElementsInGroupByElement, idCreator, type PlaitBoard, type PlaitElement } from '@plait/core';
import { PlaitDrawElement } from '@plait/draw';
import { isFrame } from '@thinkix/frames';
import { getFitPoints, getFrames, insertFrame, settleFrame } from '@thinkix/plait-utils';
import { detectDiagrams } from '../connection-graph';
import { fail, succeed, type CommandSpec } from './command';
import { findElements } from './elements';

// A diagram is listed under the id of one of its boxes.
function findWholeDiagrams(board: PlaitBoard, elements: PlaitElement[]): PlaitElement[] {
  const named = new Set(elements.map(({ id }) => id));
  const ids = detectDiagrams(board.children)
    .filter(({ id, elementIds }) => named.has(id) && named.intersection(elementIds).size === 1)
    .flatMap(({ elementIds }) => [...elementIds]);
  return board.children.filter(({ id }) => ids.includes(id));
}

function collect(board: PlaitBoard, elements: PlaitElement[]): PlaitElement[] {
  const items = [...elements, ...findWholeDiagrams(board, elements)]
    .flatMap((element) => getElementsInGroupByElement(board, element));
  const ids = new Set(items.map(({ id }) => id));
  const arrows = board.children.filter(
    (element) =>
      PlaitDrawElement.isArrowLine(element) &&
      [element.source, element.target].every(({ boundId }) => ids.has(boundId ?? '')),
  );
  return [...items, ...arrows];
}

export const frame: CommandSpec = {
  help: `frame — put elements in a named frame, one slide of a presentation
Usage: frame <name> <element-id> [element-id ...]
Example:
  frame "The problem" abc123 def456 && frame "The plan" ghi789`,
  minArgs: 1,
  needsBoard: true,
  run([name, ...references], { board }) {
    if (!name.trim()) return fail('frame: the frame needs a name');
    if (references.length === 0) return fail('frame: say which elements go in the frame');
    const { matches, errors } = findElements('frame', references, board.children);
    if (errors.length > 0) return fail(errors.join('\n'));

    // Part of a mind map stands for the whole map.
    const items = collect(board, matches.map(({ path }) => board.children[path[0]]));
    if (items.some(isFrame)) return fail('frame: a frame cannot go in a frame');
    const frames = getFrames(board);
    for (const { id, frameId } of items) {
      const other = frames.find((existing) => existing.id === frameId);
      if (other) return fail(`frame: ${id}: already in the frame “${other.name}”`);
    }

    const id = idCreator();
    insertFrame(board, { id, name: name.trim(), points: getFitPoints(board, items) });
    settleFrame(board, id);
    return succeed(`Created frame:${id} "${name.trim()}"`, { summary: `Made the frame “${name.trim()}”`, persistBoard: true });
  },
};
