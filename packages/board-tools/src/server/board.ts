import { withGroup } from '@plait/common';
import {
  KEY_TO_ELEMENT_MAP,
  RectangleClient,
  createBoard,
  depthFirstRecursion,
  withOptions,
  type PlaitBoard,
  type PlaitElement,
} from '@plait/core';
import { withDraw } from '@plait/draw';
import {
  MIND_ELEMENT_TO_NODE,
  MindElement,
  PlaitMind,
  PlaitMindComponent,
  getRectangleByNode,
  withMind,
} from '@plait/mind';
import { isFrame } from '@thinkix/plait-utils';
import { addFrameClipboard } from '../elements/frame-clipboard';
import { adjustToFrames } from '../elements/frame-members';
import { ScribbleElement } from '../elements/scribble';
import { withScribbleClipboard } from '../elements/scribble-clipboard';
import { measureText } from './measure-text';

function layOutMindMap(board: PlaitBoard, root: MindElement): void {
  const component: PlaitMindComponent = Object.create(PlaitMindComponent.prototype, { board: { value: board } });
  component.updateMindLayout(root);
}

function withRectangles(board: PlaitBoard): PlaitBoard {
  const { getRectangle, isMovable } = board;

  board.getRectangle = (element) => {
    if (ScribbleElement.isScribble(element) || isFrame(element)) return RectangleClient.getRectangleByPoints(element.points!);
    if (!MindElement.isMindElement(board, element)) return getRectangle(element);
    const maps = board.children.filter((root) => PlaitMind.isMind(root));
    maps.filter((root) => !MIND_ELEMENT_TO_NODE.has(root)).forEach((root) => layOutMindMap(board, root));
    return getRectangleByNode(MindElement.getNode(element));
  };
  board.isMovable = (element) => ScribbleElement.isScribble(element) || isFrame(element) || isMovable(element);
  return board;
}

function withElementMap(board: PlaitBoard): PlaitBoard {
  const { apply } = board;
  const elementById = new Map<string, PlaitElement>();
  const remember = (root: PlaitElement) => depthFirstRecursion(root, (element) => void elementById.set(element.id, element));
  board.children.forEach(remember);
  KEY_TO_ELEMENT_MAP.set(board, elementById);

  board.apply = (operation) => {
    const adjusted = adjustToFrames(board, operation);
    apply(adjusted);
    if (adjusted.type === 'remove_node') depthFirstRecursion(adjusted.node, ({ id }) => void elementById.delete(id));
    const paths = [...('path' in adjusted ? [adjusted.path] : []), ...('newPath' in adjusted ? [adjusted.newPath] : [])];
    paths.flatMap(([index]) => board.children[index] ?? []).forEach(remember);
  };
  return board;
}

export function createServerBoard(elements: PlaitElement[]): PlaitBoard {
  const board = withMind(withGroup(withDraw(withOptions(createBoard(elements, {})))));
  // Plait would redraw its groups here, and there is no page.
  board.onChange = () => {};
  Object.assign(board, { measureText });
  return withElementMap(addFrameClipboard(withScribbleClipboard(withRectangles(board))));
}
