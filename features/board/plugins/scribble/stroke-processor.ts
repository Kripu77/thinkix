import { distanceBetweenPointAndPoint, type Point } from '@plait/core';

const HISTORY_SIZE = 8;
const SMOOTHING = 0.7;
const MIN_INTERVAL_MS = 2;
const RESTING_INTERVAL_MS = 32;
const MIN_POINT_DISTANCE = 0.1;

interface PenInput {
  pressure?: number;
  tiltX?: number;
  tiltY?: number;
  timestamp?: number;
}

interface StrokePoint {
  point: Point;
  timestamp: number;
}

function distance(a: Point, b: Point): number {
  return distanceBetweenPointAndPoint(a[0], a[1], b[0], b[1]);
}

function speed(from: StrokePoint, to: StrokePoint): number {
  const elapsed = to.timestamp - from.timestamp;
  return elapsed > 0 ? distance(from.point, to.point) / elapsed : 0;
}

function curvature(previous: Point, point: Point, next: Point): number {
  const a = distance(previous, point);
  const b = distance(point, next);
  const c = distance(previous, next);
  const s = (a + b + c) / 2;
  const area = Math.sqrt(Math.max(0, s * (s - a) * (s - b) * (s - c)));
  return (4 * area) / (a * b * c + 0.0001);
}

function smoothingFor({ pressure = 0, tiltX = 0, tiltY = 0 }: PenInput): number {
  const pressureEffect = 1 - Math.pow(pressure, 1.2) * 0.48;
  const tiltEffect = 1 + (Math.hypot(tiltX, tiltY) / 90) * 0.21;
  return SMOOTHING * pressureEffect * tiltEffect;
}

export class StrokeProcessor {
  private history: StrokePoint[] = [];

  addPoint(point: Point, input: PenInput = {}): Point | null {
    const timestamp = input.timestamp ?? Date.now();
    const last = this.history.at(-1);

    if (last) {
      const elapsed = timestamp - last.timestamp;
      const isResting = this.history.length > 1 && distance(last.point, point) < MIN_POINT_DISTANCE;
      if (elapsed < (isResting ? RESTING_INTERVAL_MS : MIN_INTERVAL_MS)) return null;
    }

    this.history = [...this.history, { point, timestamp }].slice(-HISTORY_SIZE);
    return this.smooth(smoothingFor(input));
  }

  reset(): void {
    this.history = [];
  }

  private smooth(smoothing: number): Point {
    const { history } = this;
    const lastIndex = history.length - 1;
    const weights = history.map((current, i) => {
      if (i === lastIndex) return 1;
      const speedBoost = 1 + speed(current, history[i + 1]) * 0.16;
      const curveBoost = i > 0 ? 1 + curvature(history[i - 1].point, current.point, history[i + 1].point) * 0.21 : 1;
      return Math.pow(smoothing, (lastIndex - i) * 0.8) * speedBoost * curveBoost;
    });
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    const average = (axis: 0 | 1) =>
      history.reduce((sum, { point }, i) => sum + point[axis] * weights[i], 0) / total;
    return [average(0), average(1)];
  }
}
