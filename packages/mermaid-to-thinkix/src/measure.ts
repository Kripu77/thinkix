import type { Point, RectangleClient } from '@plait/core';
import type { CustomText } from '@plait/common';

const CURVE_SAMPLE_SPACING = 28;

export interface Label {
  rect: RectangleClient;
  leaves: CustomText[];
}

export function centerOf(rect: RectangleClient): Point {
  return [rect.x + rect.width / 2, rect.y + rect.height / 2];
}

function boundsOf(points: Point[]): RectangleClient {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

function mapperFor(svg: SVGSVGElement, element: SVGGraphicsElement): (x: number, y: number) => Point {
  const matrix = svg.getScreenCTM()!.inverse().multiply(element.getScreenCTM()!);
  return (x, y) => {
    const point = new DOMPoint(x, y).matrixTransform(matrix);
    return [point.x, point.y];
  };
}

export function measureShape(svg: SVGSVGElement, element: SVGGraphicsElement): RectangleClient {
  const map = mapperFor(svg, element);
  const box = element.getBBox();
  return boundsOf([map(box.x, box.y), map(box.x + box.width, box.y + box.height)]);
}

export function readPath(svg: SVGSVGElement, path: SVGPathElement): { points: Point[]; curved: boolean } {
  const map = mapperFor(svg, path);
  const definition = path.getAttribute('d') ?? '';
  const curved = /[CSQTA]/i.test(definition);
  const length = path.getTotalLength();

  const steps = curved ? Math.max(4, Math.round(length / CURVE_SAMPLE_SPACING)) : 0;
  const points = curved
    ? Array.from({ length: steps + 1 }, (_, index) => {
        const point = path.getPointAtLength((length * index) / steps);
        return map(point.x, point.y);
      })
    : [...definition.matchAll(/(-?[\d.]+(?:e-?\d+)?)[ ,]+(-?[\d.]+(?:e-?\d+)?)/gi)].map(([, x, y]) =>
        map(Number(x), Number(y)),
      );

  // Mermaid stops the drawn path short to fit its own arrowhead; these are the true ends.
  const encodedEnds = path.dataset.points;
  if (encodedEnds) {
    const route = JSON.parse(atob(encodedEnds)) as { x: number; y: number }[];
    const first = route[0];
    const last = route[route.length - 1];
    points[0] = map(first.x, first.y);
    points[points.length - 1] = map(last.x, last.y);
  }

  return isStraight(points) ? { points: [points[0], points[points.length - 1]], curved: false } : { points, curved };
}

function isStraight(points: Point[]): boolean {
  const [x1, y1] = points[0];
  const [x2, y2] = points[points.length - 1];
  const length = Math.hypot(x2 - x1, y2 - y1);
  if (length < 1) return false;
  return points.every(([x, y]) => Math.abs((x2 - x1) * (y - y1) - (y2 - y1) * (x - x1)) / length < 0.75);
}

/** Reads text exactly as the browser wrapped it, so the board breaks lines in the same places. */
export function readLabel(svg: SVGSVGElement, element: Element): Label | null {
  const origin = svg.getScreenCTM()!;
  const range = document.createRange();
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const corners: Point[] = [];
  const leaves: CustomText[] = [];
  let lineBottom: number | null = null;

  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const style = getComputedStyle(node.parentElement!);
    const marks: Partial<CustomText> = {
      ...(Number(style.fontWeight) >= 600 ? { bold: true } : {}),
      ...(style.fontStyle === 'italic' ? { italic: true } : {}),
    };
    let text = '';

    for (const token of node.data.matchAll(/\s+|\S+/g)) {
      if (!token[0].trim()) {
        text += ' ';
        continue;
      }
      range.setStart(node, token.index);
      range.setEnd(node, token.index + token[0].length);
      const rect = range.getBoundingClientRect();
      if (lineBottom !== null && rect.top + rect.height / 2 > lineBottom) {
        if (text) text = `${text.trimEnd()}\n`;
        else if (leaves.length > 0) leaves[leaves.length - 1].text = `${leaves[leaves.length - 1].text.trimEnd()}\n`;
      }
      lineBottom = rect.bottom;
      text += token[0];
      corners.push([rect.left - origin.e, rect.top - origin.f], [rect.right - origin.e, rect.bottom - origin.f]);
    }
    if (text) leaves.push({ text, ...marks });
  }

  if (corners.length === 0) return null;
  leaves[0].text = leaves[0].text.trimStart();
  leaves[leaves.length - 1].text = leaves[leaves.length - 1].text.trimEnd();
  return { rect: boundsOf(corners), leaves };
}

export function toHexColor(color: string): string | undefined {
  const probe = document.createElement('span');
  probe.style.color = color;
  if (!probe.style.color) return undefined;
  document.body.appendChild(probe);
  const channels = getComputedStyle(probe).color.match(/[\d.]+/g)?.map(Number);
  probe.remove();
  if (!channels || channels[3] === 0) return undefined;
  if (channels[3] !== undefined) return `rgba(${channels.join(', ')})`;
  return `#${channels.map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`;
}
