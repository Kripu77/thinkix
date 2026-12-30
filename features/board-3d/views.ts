import { MAX_ZOOM, MIN_ZOOM, type Point } from '@plait/core';
import { MathUtils, Vector3 } from 'three';
import { mix, type Camera } from '@/features/board/utils/camera';

export const FIELD_OF_VIEW = 35;
const FIT_MARGIN = 1.2;
// Looking straight down, the camera would not know which way is up.
const LEAST_POLAR = 1e-5;
const REACH = 2 * Math.tan(MathUtils.degToRad(FIELD_OF_VIEW / 2));

export interface Angle {
  polar: number;
  azimuth: number;
}

export interface View extends Angle {
  target: Vector3;
  distance: number;
}

export interface Size {
  width: number;
  height: number;
}

export const getDistance = (zoom: number, { height }: Size) => height / (zoom * REACH);
export const getZoomAt = (depth: number, { height }: Size) => height / (depth * REACH);

export function toDirection({ polar, azimuth }: Angle): Vector3 {
  return new Vector3().setFromSphericalCoords(1, Math.max(polar, LEAST_POLAR), azimuth);
}

export function getFlatView({ origination: [x, y], zoom }: Camera, size: Size): View {
  return {
    target: new Vector3(x + size.width / zoom / 2, 0, y + size.height / zoom / 2),
    distance: getDistance(zoom, size),
    polar: 0,
    azimuth: 0,
  };
}

export function getFittedView(points: Vector3[], angle: Angle, { width, height }: Size): View {
  const toCamera = toDirection(angle);
  const right = new Vector3(Math.cos(angle.azimuth), 0, -Math.sin(angle.azimuth));
  const up = new Vector3().crossVectors(toCamera, right);
  const depths = points.map((point) => point.dot(toCamera));
  const getPlace = (axis: Vector3, slope: number) => {
    const most = Math.max(...points.map((point, index) => point.dot(axis) + slope * depths[index]));
    const least = Math.max(...points.map((point, index) => -point.dot(axis) + slope * depths[index]));
    return { middle: (most - least) / 2, distance: (most + least) / 2 / slope };
  };
  const slope = REACH / 2 / FIT_MARGIN;
  const across = getPlace(right, (slope * width) / height);
  const along = getPlace(up, slope);
  const middleDepth = (Math.min(...depths) + Math.max(...depths)) / 2;
  const target = right
    .multiplyScalar(across.middle)
    .addScaledVector(up, along.middle)
    .addScaledVector(toCamera, middleDepth);
  return { ...angle, target, distance: Math.max(across.distance, along.distance) - middleDepth };
}

export function mixViews(from: View, to: View, progress: number): View {
  return {
    target: from.target.clone().lerp(to.target, progress),
    distance: from.distance * (to.distance / from.distance) ** progress,
    polar: mix(from.polar, to.polar, progress),
    azimuth: mix(from.azimuth, to.azimuth, progress),
  };
}

export function landOn([x, y]: Point, onScreen: { x: number; y: number }, scale: number): Camera {
  const zoom = MathUtils.clamp(scale, MIN_ZOOM, MAX_ZOOM);
  return { origination: [x - onScreen.x / zoom, y - onScreen.y / zoom], zoom };
}
