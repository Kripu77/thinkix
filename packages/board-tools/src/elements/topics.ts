import { Transforms, type PlaitBoard, type PlaitElement } from '@plait/core';
import { INHERIT_ATTRIBUTE_KEYS, MindElement, PlaitMind } from '@plait/mind';
import { parseMarkdownToMindElement } from '@thinkix/plait-utils';
import { getBoardThemeMode } from '@thinkix/shared';
import { findElement, type ElementMatch } from '../element-tree';
import { getTextBody } from '../serializer';
import { styleText } from '../text-edit';
import { syncElementsForBoardTheme } from './theme-elements';

const LINE_START = /^([ \t]*)(?:[-*+][ \t]+)?/gm;

export const isTopic = (board: PlaitBoard, element: PlaitElement) => MindElement.isMindElement(board, element);

function getBranchLook(parent: PlaitElement): Partial<PlaitElement> {
  if (PlaitMind.isMind(parent)) return {};
  const keys = INHERIT_ATTRIBUTE_KEYS.filter((key) => key !== 'layout' && parent[key] != null);
  return Object.fromEntries(keys.map((key) => [key, parent[key]]));
}

function matchLook(topic: PlaitElement, parent: PlaitElement, neighbour: PlaitElement): PlaitElement {
  const size = getTextBody(neighbour)?.children.at(-1)?.['font-size'];
  return {
    ...topic,
    ...getBranchLook(parent),
    ...styleText(topic, { fontSize: size, 'font-size': size }),
    children: topic.children?.map((child) => matchLook(child, parent, neighbour)),
  };
}

function insertTopics(board: PlaitBoard, topics: PlaitElement[], { element: parent, path }: ElementMatch): void {
  const start = parent.children?.length ?? 0;
  topics.forEach((topic, index) => Transforms.insertNode(board, topic, [...path, start + index]));
  if (parent.isCollapsed) Transforms.setNode(board, { isCollapsed: false }, path);
}

export function addTopics(board: PlaitBoard, outline: string, parent: ElementMatch): PlaitElement[] {
  const list = outline.replace(LINE_START, '$1- ');
  const neighbour = parent.element.children?.at(-1) ?? parent.element;
  const topics = (parseMarkdownToMindElement(list)?.children ?? []).map((topic) => matchLook(topic, parent.element, neighbour));
  const themed = syncElementsForBoardTheme(topics, getBoardThemeMode(board.theme));
  insertTopics(board, themed, parent);
  return themed;
}

export function findNewParent(board: PlaitBoard, { element, path }: ElementMatch, reference: string): ElementMatch | { warning: string } {
  if (!isTopic(board, element) || path.length === 1) return { warning: 'parent is only for a topic inside a mind map, not its centre' };
  const parent = findElement(board.children, reference);
  if (!parent) return { warning: `parent: ${reference}: No such element` };
  if (!isTopic(board, parent.element)) return { warning: `parent: ${reference} is not a topic of a mind map` };
  const isInside = path.every((step, index) => step === parent.path[index]);
  return isInside ? { warning: 'parent: a topic cannot go under itself' } : parent;
}

export function removeElement(board: PlaitBoard, path: number[]): void {
  const [rootIndex, branchIndex] = path;
  const { rightNodeCount } = board.children[rootIndex];
  Transforms.removeNode(board, path);
  const wasOnRight = path.length === 2 && branchIndex < rightNodeCount;
  if (wasOnRight) Transforms.setNode(board, { rightNodeCount: rightNodeCount - 1 }, [rootIndex]);
}

export function moveTopic(board: PlaitBoard, id: string, parentId: string): void {
  const { element, path } = findElement(board.children, id)!;
  const topic = { ...element };
  delete topic.offset;
  removeElement(board, path);
  insertTopics(board, [topic], findElement(board.children, parentId)!);
}
