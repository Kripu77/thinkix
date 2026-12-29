import type { RoughSVG } from 'roughjs/bin/svg';
import type { Options } from 'roughjs/bin/core';
import { PRIMARY_COLOR } from '@plait/common';
import type { PlaitElement } from '@plait/core';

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

// Rough strokes are written with C commands, so anything else was drawn straight by Plait.
const CLEAN_PATH_RE = /^[MLQ\s\d.e+-]+Z?$/;

let currentDrawingElement: PlaitElement | null = null;

// Selection outlines and handles stay crisp; only the drawing itself is sketched.
const INTERFACE_COLORS = [PRIMARY_COLOR, '#999', '#99999995'];

function isInterfaceDrawing(options: unknown): boolean {
  const { stroke, fill } = (options ?? {}) as Partial<Options>;
  return INTERFACE_COLORS.some((color) => color === stroke || color === fill);
}

export function setCurrentDrawingElement(element: PlaitElement | null): PlaitElement | null {
  const prev = currentDrawingElement;
  currentDrawingElement = element;
  return prev;
}

export function seedFromId(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = ((hash << 5) - hash + id.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) || 1;
}

/** The settings Excalidraw uses for its "artist" strokes, without the bowing. */
function getSketchOptions({ stroke, strokeWidth = 2, strokeLineDash }: Partial<Options>): Partial<Options> {
  const isBroken = Boolean(strokeLineDash?.length);
  return {
    roughness: 1,
    // Bowing grows with length, which pulls the two strokes of a long line apart.
    bowing: 0,
    preserveVertices: true,
    // A second pass would fill in the gaps of a dashed line.
    disableMultiStroke: isBroken,
    strokeWidth: isBroken ? strokeWidth + 0.5 : strokeWidth,
    fillWeight: strokeWidth / 2,
    hachureGap: strokeWidth * 4,
    seed: currentDrawingElement ? seedFromId(currentDrawingElement.id) : 1,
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
        if (isInterfaceDrawing(last)) return value.apply(target, args);
        const options = (hasOptions ? last : {}) as Partial<Options>;
        const shape = hasOptions ? args.slice(0, -1) : args;
        return value.apply(target, [...shape, { ...options, ...getSketchOptions(options) }]);
      };
    },
  });
}

/** Plait draws straight lines and arrowheads as plain paths, without rough.js. */
export function sketchPlainPaths(g: SVGGElement, roughSVG: RoughSVG): void {
  for (const path of g.querySelectorAll('path')) {
    const d = path.getAttribute('d')?.trim();
    const parent = path.parentElement;
    if (!d || !parent || !CLEAN_PATH_RE.test(d)) continue;

    const dash = path.getAttribute('stroke-dasharray');
    const sketch = roughSVG.path(d, {
      stroke: path.getAttribute('stroke') ?? undefined,
      strokeWidth: Number(path.getAttribute('stroke-width') ?? 1),
      ...(dash && { strokeLineDash: dash.split(/[\s,]+/).map(Number) }),
    });

    if (parent.tagName !== 'g' || parent === (g as Element)) {
      path.replaceWith(sketch);
      continue;
    }
    // The wrapper masks the line where its label sits.
    const mask = parent.getAttribute('mask');
    if (mask) sketch.setAttribute('mask', mask);
    sketch.append(...[...parent.children].filter((child) => child !== path));
    parent.replaceWith(sketch);
  }
}
