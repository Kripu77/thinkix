import {
  getSelectedElements,
  RectangleClient,
  Transforms,
  type PlaitBoard,
  type Point,
} from '@plait/core';
import {
  Alignment,
  getRectangleResizeHandleRefs,
  RESIZE_HANDLE_DIAMETER,
  ResizeHandle,
  withResize,
} from '@plait/common';
import { getRectangleByNode, MindElement, NodeSpace, PlaitMind, type PlaitMindBoard } from '@plait/mind';

const { nw, n, ne, e, se, s, sw, w } = ResizeHandle;
const WEST = [nw, w, sw];
const EAST = [ne, e, se];
const NORTH = [nw, n, ne];
const SOUTH = [sw, s, se];

interface ResizeStart {
  topicWidth: number;
  height: number;
  isLeftOfParent: boolean;
}

export function withMindResize(plaitBoard: PlaitBoard): PlaitBoard {
  const board = plaitBoard as PlaitMindBoard;
  let start: ResizeStart | null = null;

  return withResize<MindElement>(board, {
    key: 'mind-node',
    canResize: () => true,
    hitTest: (point: Point) => {
      const [element, ...others] = getSelectedElements(board);
      if (!element || others.length > 0 || !MindElement.isMindElement(board, element)) return null;
      const rectangle = getRectangleByNode(MindElement.getNode(element));
      const pointer = RectangleClient.getRectangleByPoints([point, point]);
      const hit = getRectangleResizeHandleRefs(rectangle, RESIZE_HANDLE_DIAMETER).find((ref) =>
        RectangleClient.isHit(pointer, ref.rectangle),
      );
      return hit ? { element, rectangle, handle: hit.handle, cursorClass: hit.cursorClass } : null;
    },
    beforeResize: ({ element }) => {
      const node = MindElement.getNode(element);
      start = {
        topicWidth: NodeSpace.getTopicDynamicWidth(board, element),
        height: getRectangleByNode(node).height,
        isLeftOfParent: Boolean(node.left),
      };
    },
    onResize: ({ element, handle, path }, { startPoint, endPoint }) => {
      if (!start) return;
      const isRoot = PlaitMind.isMind(element);
      const isWest = WEST.includes(handle);
      const isNorth = NORTH.includes(handle);
      const movesX = isWest || EAST.includes(handle);
      const movesY = isNorth || SOUTH.includes(handle);
      const growX = movesX ? (endPoint[0] - startPoint[0]) * (isWest ? -1 : 1) : 0;
      const growY = movesY ? (endPoint[1] - startPoint[1]) * (isNorth ? -1 : 1) : 0;

      const manualWidth = Math.max(start.topicWidth + growX, NodeSpace.getNodeResizableMinWidth(board, element));
      // Auto-layout keeps a child centred on its branch, so it grows both ways to stay under the pointer.
      const height = Math.max(start.height + growY * (isRoot ? 1 : 2), 0);
      const { topic } = element.data;
      const changes: Partial<MindElement> = {
        data: { ...element.data, topic: { ...topic, align: topic.align ?? Alignment.center } },
        ...(movesX && { manualWidth }),
        ...(movesY && { manualHeight: height }),
      };

      const addedWidth = manualWidth - start.topicWidth;
      if (isRoot) {
        const [x, y] = element.points![0];
        changes.points = [[isWest ? x - addedWidth : x, isNorth ? y + start.height - height : y]];
      } else if (movesX && isWest !== start.isLeftOfParent) {
        const [x, y] = element.offset ?? [0, 0];
        changes.offset = [x + (isWest ? -addedWidth : addedWidth), y];
      }
      Transforms.setNode(board, changes, path as number[]);
    },
    afterResize: () => {
      start = null;
    },
  });
}
