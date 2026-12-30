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
import { getVideo, VIDEO_SIZE } from '@thinkix/plait-utils';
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

interface Growth {
  addedWidth: number;
  addedHeight: number;
  changes: Partial<MindElement>;
}

const VIDEO_RATIO = VIDEO_SIZE.width / VIDEO_SIZE.height;

function growVideo({ data }: MindElement, { topicWidth }: ResizeStart, growth: number): Growth {
  const width = Math.max(topicWidth + growth, VIDEO_SIZE.width);
  const height = width / VIDEO_RATIO;
  return {
    addedWidth: width - topicWidth,
    addedHeight: (width - topicWidth) / VIDEO_RATIO,
    changes: { data: { ...data, image: { ...data.image!, width, height } }, manualWidth: VIDEO_SIZE.width },
  };
}

export function withMindResize(plaitBoard: PlaitBoard): PlaitBoard {
  const board = plaitBoard as PlaitMindBoard;
  let start: ResizeStart | null = null;

  const growNode = (element: MindElement, { topicWidth, height }: ResizeStart, growX?: number, growY?: number): Growth => {
    const manualWidth = Math.max(topicWidth + (growX ?? 0), NodeSpace.getNodeResizableMinWidth(board, element));
    const manualHeight = Math.max(height + (growY ?? 0), 0);
    const { topic } = element.data;
    return {
      addedWidth: manualWidth - topicWidth,
      addedHeight: manualHeight - height,
      changes: {
        data: { ...element.data, topic: { ...topic, align: topic.align ?? Alignment.center } },
        ...(growX !== undefined && { manualWidth }),
        ...(growY !== undefined && { manualHeight }),
      },
    };
  };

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
      const dragX = (endPoint[0] - startPoint[0]) * (isWest ? -1 : 1);
      const dragY = (endPoint[1] - startPoint[1]) * (isNorth ? -1 : 1);
      const videoGrowth = Math.max(
        movesX ? dragX : -Infinity,
        movesY ? dragY * VIDEO_RATIO * (isRoot || movesX ? 1 : 2) : -Infinity,
      );

      const { addedWidth, addedHeight, changes } = getVideo(element)
        ? growVideo(element, start, videoGrowth)
        : growNode(element, start, movesX ? dragX : undefined, movesY ? dragY * (isRoot ? 1 : 2) : undefined);

      if (isRoot) {
        const [x, y] = element.points![0];
        changes.points = [[isWest ? x - addedWidth : x, isNorth ? y - addedHeight : y]];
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
