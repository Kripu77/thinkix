import type { Point, Rect } from './frame';

export interface Camera {
  /** The board point in the top left corner of the view. */
  origination: Point;
  zoom: number;
}

// Plait's own limits, which it does not apply when it is given a camera.
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 4;

/** Centres `rect` and makes it as large as fits. `padding` is in screen pixels, on every side. */
export function fitCamera(rect: Rect, container: Pick<Rect, 'width' | 'height'>, padding: number): Camera {
  const fitZoom = Math.min(
    (container.width - padding * 2) / Math.max(rect.width, 1),
    (container.height - padding * 2) / Math.max(rect.height, 1),
  );
  const zoom = Math.min(Math.max(fitZoom, MIN_ZOOM), MAX_ZOOM);
  return {
    origination: [
      rect.x + rect.width / 2 - container.width / (2 * zoom),
      rect.y + rect.height / 2 - container.height / (2 * zoom),
    ],
    zoom,
  };
}
