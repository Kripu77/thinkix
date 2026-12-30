import type { RectangleClient } from '@plait/core';
import { Box2, Frustum, Matrix4, Plane, Vector2, Vector3, type Object3D, type PerspectiveCamera } from 'three';
import { getZoomAt } from './views';

const MAX_SIDE = 4096;
// Past this, a floor is so far off that its overview is sharp enough.
const DEEPEST = 4;

export interface SharpArea {
  area: RectangleClient;
  scale: number;
}

export function limitScale({ width, height }: RectangleClient, scale: number, maxPixels: number): number {
  return Math.min(scale, MAX_SIDE / Math.max(width, height), Math.sqrt(maxPixels / (width * height)));
}

function clip(polygon: Vector3[], plane: Plane): Vector3[] {
  return polygon.flatMap((point, index) => {
    const next = polygon[(index + 1) % polygon.length];
    const [here, there] = [plane.distanceToPoint(point), plane.distanceToPoint(next)];
    const kept = here >= 0 ? [point] : [];
    const isCrossing = here >= 0 !== there >= 0;
    return isCrossing ? [...kept, point.clone().lerp(next, here / (here - there))] : kept;
  });
}

export function getSharpArea(
  { x, y, width, height }: RectangleClient,
  floor: Object3D,
  camera: PerspectiveCamera,
  pixelHeight: number,
): SharpArea | null {
  const toScreen = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const corners = [
    [x, y],
    [x + width, y],
    [x + width, y + height],
    [x, y + height],
  ].map(([left, top]) => floor.localToWorld(new Vector3(left, top, 0)));
  const inView = new Frustum().setFromProjectionMatrix(toScreen).planes.reduce(clip, corners);
  if (inView.length === 0) return null;

  const forward = camera.getWorldDirection(new Vector3());
  const getDepth = (point: Vector3) => point.clone().sub(camera.position).dot(forward);
  const nearest = Math.min(...inView.map(getDepth));
  const reach = new Plane(forward.clone().negate(), forward.dot(camera.position) + nearest * DEEPEST);
  const near = clip(inView, reach);

  const box = new Box2().setFromPoints(
    near.map((point) => floor.worldToLocal(point.clone())).map((point) => new Vector2(point.x, point.y)),
  );
  const size = box.getSize(new Vector2());
  if (size.x < 1 || size.y < 1) return null;
  return {
    area: { x: box.min.x, y: box.min.y, width: size.x, height: size.y },
    scale: getZoomAt(nearest, { width: 0, height: pixelHeight }),
  };
}
