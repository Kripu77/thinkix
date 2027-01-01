import { RectangleClient } from '@plait/core';
import type { GridFrame } from '@thinkix/shared';

const MARGIN = 28;
const CARD_SHAPE = 16 / 10;
export const CARD_WIDTH = 360;
// Thinkix's widest template needs 3,540 and can still be made out.
const WIDEST_FIT = 3600;

const getCenter = ({ x, y, width, height }: GridFrame) => ({ x: x + width / 2, y: y + height / 2 });

function frameAround(area: GridFrame): GridFrame {
  const center = getCenter(area);
  const wide = Math.max(area.width + 2 * MARGIN, (area.height + 2 * MARGIN) * CARD_SHAPE, CARD_WIDTH);
  const high = wide / CARD_SHAPE;
  return { x: center.x - wide / 2, y: center.y - high / 2, width: wide, height: high };
}

export const isTouching = (a: GridFrame, b: GridFrame) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

function findNearest(shapes: GridFrame[], view: GridFrame): GridFrame {
  const center = getCenter(view);
  const distances = shapes.map((shape) => {
    const { x, y } = getCenter(shape);
    return Math.hypot(x - center.x, y - center.y);
  });
  return shapes[distances.indexOf(Math.min(...distances))];
}

export function chooseFrame(shapes: GridFrame[], lastView: GridFrame): GridFrame {
  const fitted = frameAround(RectangleClient.getBoundingRectangle(shapes));
  if (fitted.width <= WIDEST_FIT) return fitted;

  const seen = frameAround(lastView);
  const view = seen.width <= WIDEST_FIT ? seen : { ...seen, ...frameAround({ ...getCenter(seen), width: WIDEST_FIT - 2 * MARGIN, height: 0 }) };
  if (shapes.some((shape) => isTouching(shape, view))) return view;
  const nearest = getCenter(findNearest(shapes, view));
  return { ...view, x: nearest.x - view.width / 2, y: nearest.y - view.height / 2 };
}
