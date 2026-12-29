import type { ImageProps, PlaitImageBoard } from '@plait/common';
import type { PlaitBoard } from '@plait/core';
import { renderComponent } from './render-component';

function Image({ imageItem, getRectangle }: ImageProps) {
  const { width, height } = getRectangle();
  return (
    <img
      src={imageItem.url}
      alt=""
      className="pointer-events-none absolute left-0 top-0 max-w-none"
      style={{ width, height }}
      draggable={false}
    />
  );
}

export function addImageRenderer(board: PlaitBoard): PlaitBoard {
  const imageBoard = board as PlaitBoard & PlaitImageBoard;
  imageBoard.renderImage = (container, props) => renderComponent(Image, container, props);
  return imageBoard;
}
