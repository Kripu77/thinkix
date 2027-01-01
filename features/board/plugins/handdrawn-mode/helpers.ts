import type { RoughSVG } from 'roughjs/bin/svg';
import type { Options } from 'roughjs/bin/core';
import { PRIMARY_COLOR } from '@plait/common';
import { NODE_TO_INDEX, RectangleClient, distanceBetweenPointAndPoint, type PlaitElement, type Point } from '@plait/core';
import { ScribbleElement } from '@thinkix/board-tools/elements/scribble';
import { getSoftPath } from './soft-corners';

const ROUGH_DRAW_METHODS = new Set([
  'line',
  'rectangle',
  'ellipse',
  'circle',
  'linearPath',
  'polygon',
  'arc',
  'curve',
  'path',
]);

const ROUGHNESS = 1;
const SMALL_SIDE = 20;
const SMALL_LENGTH = 50;
const CURVE_STEP = 40;
const BEND_STEP = 10;
const BEND = 0.35;

const UNSKETCHED_PATH_RE = /^[MLQ\s\d.e+-]+Z?$/;

let currentDrawingElement: PlaitElement | null = null;

const INTERFACE_COLORS = [PRIMARY_COLOR, `${PRIMARY_COLOR}ff`, '#999', '#99999995'];

function isInterfaceDrawing(options: unknown): boolean {
  const { stroke, fill } = (options ?? {}) as Partial<Options>;
  return INTERFACE_COLORS.some((color) => color === stroke || color === fill);
}

export function setCurrentDrawingElement(element: PlaitElement | null): PlaitElement | null {
  const prev = currentDrawingElement;
  currentDrawingElement = element;
  return prev;
}

function seedFromId(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = ((hash << 5) - hash + id.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) || 1;
}

// Plait gives a shape a new id on every move until it is let go.
function getSeed(element: PlaitElement | null): number {
  return element && NODE_TO_INDEX.has(element) ? seedFromId(element.id) : 1;
}

function getRoughness({ type, points }: PlaitElement): number {
  if (!points || points.length < 2) return ROUGHNESS;
  const { width, height } = RectangleClient.getRectangleByPoints(points);
  const isThin = type === 'geometry' && Math.min(width, height) < SMALL_SIDE;
  return isThin || Math.max(width, height) < SMALL_LENGTH ? ROUGHNESS / 2 : ROUGHNESS;
}

function getDirection(points: Point[], index: number): number {
  const [[x, y], [nextX, nextY]] = points.slice(index, index + 2);
  return Math.atan2(nextY - y, nextX - x);
}

// Every point of a curve gets its own wobble, and Plait sends dozens.
function thinCurve(points: Point[]): Point[] {
  const end = points[points.length - 1];
  const kept = [0];
  for (const [index, point] of points.slice(0, -1).entries()) {
    const last = kept[kept.length - 1];
    const isBend = Math.cos(getDirection(points, index) - getDirection(points, last)) < Math.cos(BEND);
    const step = isBend ? BEND_STEP : CURVE_STEP;
    if ([points[last], end].every((near) => distanceBetweenPointAndPoint(...near, ...point) >= step)) kept.push(index);
  }
  return [...kept.map((index) => points[index]), end];
}

function getSketchOptions({ stroke, strokeWidth = 2, strokeLineDash, disableMultiStroke }: Partial<Options>): Partial<Options> {
  const isBroken = Boolean(strokeLineDash?.length);
  const fullRoughness = currentDrawingElement ? getRoughness(currentDrawingElement) : ROUGHNESS;
  const roughness = disableMultiStroke ? ROUGHNESS / 2 : fullRoughness;
  return {
    roughness,
    curveFitting: 1,
    preserveVertices: true,
    disableMultiStroke: isBroken || disableMultiStroke,
    strokeWidth: isBroken ? strokeWidth + 0.5 : strokeWidth,
    fillWeight: strokeWidth / 2,
    hachureGap: strokeWidth * 4,
    seed: getSeed(currentDrawingElement),
    ...(disableMultiStroke && { fillShapeRoughnessGain: -roughness }),
    ...(stroke && { stroke }),
  };
}

export function createRoughSVGProxy(original: RoughSVG): RoughSVG {
  return new Proxy(original, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (typeof prop !== 'string' || !ROUGH_DRAW_METHODS.has(prop) || typeof value !== 'function') {
        return value;
      }
      return (...args: unknown[]) => {
        const last = args.at(-1);
        const hasOptions = typeof last === 'object' && last !== null && !Array.isArray(last);
        if (isInterfaceDrawing(last) || ScribbleElement.isScribble(currentDrawingElement)) return value.apply(target, args);
        const options = (hasOptions ? last : {}) as Partial<Options>;
        const shape = hasOptions ? args.slice(0, -1) : args;
        const sketchOptions = { ...options, ...getSketchOptions(options) };
        const softPath = currentDrawingElement && getSoftPath(currentDrawingElement, options.strokeWidth ?? 0);
        if (softPath) return target.path(softPath, sketchOptions);
        if (prop === 'curve') shape[0] = thinCurve(shape[0] as Point[]);
        return value.apply(target, [...shape, sketchOptions]);
      };
    },
  });
}

function readPoints(path: string): Point[] {
  const numbers = path.match(/-?[\d.]+(e-?\d+)?/g)!.map(Number);
  return numbers.flatMap((x, index) => (index % 2 ? [] : [[x, numbers[index + 1]] as Point]));
}

export function sketchPlainPaths(g: SVGGElement, roughSVG: RoughSVG, isCurve: boolean): void {
  for (const path of g.querySelectorAll('path')) {
    const d = path.getAttribute('d')?.trim();
    const parent = path.parentElement;
    if (!d || !parent || !UNSKETCHED_PATH_RE.test(d)) continue;

    const dash = path.getAttribute('stroke-dasharray');
    const options: Options = {
      stroke: path.getAttribute('stroke') ?? undefined,
      strokeWidth: Number(path.getAttribute('stroke-width') ?? 1),
      fill: path.getAttribute('fill') ?? undefined,
      fillStyle: 'solid',
      disableMultiStroke: d.endsWith('Z'),
      ...(dash && { strokeLineDash: dash.split(/[\s,]+/).map(Number) }),
    };
    const sketch = isCurve ? roughSVG.curve(readPoints(d), options) : roughSVG.path(d, options);

    if (parent.tagName !== 'g' || parent === (g as Element)) {
      path.replaceWith(sketch);
      continue;
    }
    const mask = parent.getAttribute('mask');
    if (mask) sketch.setAttribute('mask', mask);
    sketch.append(...[...parent.children].filter((child) => child !== path));
    parent.replaceWith(sketch);
  }
}
