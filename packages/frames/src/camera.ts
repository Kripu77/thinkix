import type { Point, Rect } from './frame';

export interface Camera {
  origination: Point;
  zoom: number;
}

// Plait skips its own limits when it is given a camera.
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 4;

export function centerCamera([x, y]: Point, { width, height }: Pick<Rect, 'width' | 'height'>, zoom: number): Camera {
  return { origination: [x - width / (2 * zoom), y - height / (2 * zoom)], zoom };
}

export function fitCamera(rect: Rect, container: Pick<Rect, 'width' | 'height'>, padding: number): Camera {
  const fitZoom = Math.min(
    (container.width - padding * 2) / Math.max(rect.width, 1),
    (container.height - padding * 2) / Math.max(rect.height, 1),
  );
  const zoom = Math.min(Math.max(fitZoom, MIN_ZOOM), MAX_ZOOM);
  return centerCamera([rect.x + rect.width / 2, rect.y + rect.height / 2], container, zoom);
}
