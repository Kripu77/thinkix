import { PlaitNode, RectangleClient, type PlaitBoard, type PlaitElement, type PlaitOperation } from '@plait/core';
import { getVideo, VIDEO_SIZE } from '@thinkix/plait-utils';

const MIN_WIDTH = VIDEO_SIZE.width;

const getWidth = ({ data, points }: Partial<PlaitElement>): number =>
  data?.image?.width ?? (points?.length === 2 ? Math.round(RectangleClient.getRectangleByPoints(points).width) : MIN_WIDTH);

function shrinksTooFar(board: PlaitBoard, operation: PlaitOperation): boolean {
  if (operation.type !== 'set_node') return false;
  const element = PlaitNode.get(board, operation.path) as PlaitElement;
  const width = getWidth(operation.newProperties);
  const changed = { ...element, ...operation.newProperties } as PlaitElement;
  return width < MIN_WIDTH && width < getWidth(element) && getVideo(changed) !== undefined;
}

export function withVideoSize(board: PlaitBoard): PlaitBoard {
  const { apply } = board;
  board.apply = (operation) => {
    if (!shrinksTooFar(board, operation)) apply(operation);
  };
  return board;
}
