import { NODE_TO_INDEX, type PlaitElement, type Point } from '@plait/core';
import { PRIMARY_COLOR } from '@plait/common';
import { createScribbleElement } from '@thinkix/board-tools/elements/scribble';
import rough from 'roughjs';
import type { RoughSVG } from 'roughjs/bin/svg';
import { describe, expect, it } from 'vitest';
import { stretchArrowheads } from '@/features/board/plugins/handdrawn-mode/arrowheads';
import { createRoughSVGProxy, setCurrentDrawingElement } from '@/features/board/plugins/handdrawn-mode/helpers';
import { getSoftPath } from '@/features/board/plugins/handdrawn-mode/soft-corners';

const createSvg = () => document.createElementNS('http://www.w3.org/2000/svg', 'svg');
const readNumbers = (path: string) => path.match(/-?\d+(\.\d+)?/g)!.map(Number);

const createPlain = () => rough.svg(createSvg(), { options: { roughness: 0 } });

function sketch(element: Partial<PlaitElement>, draw: (roughSVG: RoughSVG) => SVGGElement): string {
  const previous = setCurrentDrawingElement(element as PlaitElement);
  const { innerHTML } = draw(createRoughSVGProxy(createPlain()));
  setCurrentDrawingElement(previous);
  return innerHTML;
}

it('draws ink where the pen went, so a growing stroke holds still', () => {
  const points = Array.from({ length: 80 }, (_, x): Point => [x * 4, Math.sin(x / 9) * 50]);
  const draw = (roughSVG: RoughSVG) => roughSVG.curve(points, { stroke: '#000000', strokeWidth: 2 });
  expect(sketch(createScribbleElement(points), draw)).toBe(draw(createPlain()).innerHTML);
});

it('sketches a shape in a plain grey', () => {
  const draw = (roughSVG: RoughSVG) => roughSVG.line(0, 0, 90, 0, { stroke: '#999999' });
  expect(sketch({ id: 'a' }, draw)).not.toBe(draw(createPlain()).innerHTML);
});

it('leaves the dots around a selected shape alone', () => {
  const box = { id: 'a', type: 'geometry', shape: 'roundRectangle', points: [[0, 0], [200, 120]] as Point[] };
  const draw = (roughSVG: RoughSVG) => roughSVG.circle(-12, 60, 6, { stroke: 'none', fill: `${PRIMARY_COLOR}ff`, fillStyle: 'solid' });
  expect(sketch(box, draw)).toBe(draw(createPlain()).innerHTML);
});

describe('the wobble', () => {
  const draw = (roughSVG: RoughSVG) => roughSVG.rectangle(0, 0, 90, 90, { stroke: '#000000' });
  const sketchBox = (id: string, points?: Point[], isOnBoard = false) => {
    const element = { id, type: 'geometry', points };
    if (isOnBoard) NODE_TO_INDEX.set(element, 0);
    return sketch(element, draw);
  };

  it('holds still until a shape is on the board', () => {
    expect(sketchBox('first move')).toBe(sketchBox('second move'));
    expect(sketchBox('one', undefined, true)).not.toBe(sketchBox('two', undefined, true));
  });

  it('is smaller on a small shape, and the same on every mind map topic', () => {
    const [topic, root, small] = [undefined, [[0, 0]], [[0, 0], [15, 15]]].map((points) => sketchBox('a', points as Point[]));
    expect(root).toBe(topic);
    expect(small).not.toBe(topic);
  });
});

describe('soft corners', () => {
  const geometry = (shape: string, points: Point[]) => ({ id: 'a', type: 'geometry', shape, points }) as PlaitElement;

  it('rounds a quarter of the short side, and 32 at most', () => {
    const small = getSoftPath(geometry('roundRectangle', [[0, 0], [102, 62]]), 2)!;
    expect(readNumbers(small).slice(0, 2)).toEqual([16, 1]);
    expect(small).toContain('Q 101 1 101 16');
    const large = getSoftPath(geometry('roundRectangle', [[0, 0], [1002, 802]]), 2)!;
    expect(readNumbers(large).slice(0, 2)).toEqual([33, 1]);
  });

  it('softens the points of a diamond, keeps its fill, and leaves other shapes alone', () => {
    const points: Point[] = [[0, 0], [82, 42]];
    const options = { stroke: '#000000', strokeWidth: 2, fill: '#ffec99', fillStyle: 'solid' };
    const draw = (roughSVG: RoughSVG) => roughSVG.polygon([[41, 1], [81, 21], [41, 41], [1, 21]], options);
    expect(getSoftPath(geometry('diamond', points), 2)).toContain('C 41 1 41 1');
    expect(sketch(geometry('diamond', points), draw)).toContain('fill="#ffec99"');
    expect(sketch(geometry('diamond', points), draw)).not.toBe(sketch(geometry('rectangle', points), draw));
    expect(getSoftPath(geometry('rectangle', points), 2)).toBeNull();
  });
});

describe('arrowheads', () => {
  const stretch = (source: string, target: string, points: Point[], shape = 'straight', strokeWidth = 2) => {
    const svg = createSvg();
    const heads = [source, target].filter((marker) => marker !== 'none');
    const head = `<g><path d="M 1 1 L 2 2 L 3 1" stroke-width="${strokeWidth}" /></g>`;
    svg.innerHTML = `<g mask="url(#m)"><path d="M 0 0 L 9 9" /></g><mask></mask><g>${heads.map(() => head).join('')}</g>`;
    const line = { id: 'a', type: 'arrow-line', shape, source: { marker: source }, target: { marker: target } };
    stretchArrowheads(svg as unknown as SVGGElement, line as never, points);
    return [...svg.querySelectorAll('path')].map((path) => path.getAttribute('d')!);
  };
  const measureHead = (path: string) => {
    const [x, y, tipX, tipY, otherX, otherY] = readNumbers(path);
    const length = Math.hypot(x - tipX, y - tipY);
    const angle = (Math.asin(Math.hypot(x - otherX, y - otherY) / 2 / length) * 180) / Math.PI;
    return { length: Math.round(length), angle: Math.round(angle), tip: [tipX, tipY] };
  };

  it('opens a long arrowhead at its own end, and leaves the line alone', () => {
    const [line, start, end] = stretch('solid-triangle', 'open-triangle', [[0, 0], [200, 0]]);
    expect(line).toBe('M 0 0 L 9 9');
    expect(measureHead(start)).toEqual({ length: 15, angle: 25, tip: [0, 0] });
    expect(measureHead(end)).toEqual({ length: 25, angle: 20, tip: [200, 0] });
    expect([start.endsWith('Z'), end.endsWith('Z')]).toEqual([true, false]);
  });

  it.each([
    ['a short arrow', [[0, 0], [30, 0]], 'straight', 15, 27],
    ['a short last stretch', [[0, 0], [200, 0], [200, 36]], 'elbow', 18, 25],
    ['a curve of tiny steps', Array.from({ length: 101 }, (_, x) => [x * 2, 0]), 'curve', 25, 20],
    ['a tiny arrow', [[0, 0], [6, 0]], 'straight', 10, 30],
  ] as [string, Point[], string, number, number][])('fits %s', (_, points, shape, length, angle) => {
    expect(measureHead(stretch('none', 'open-triangle', points, shape)[1])).toMatchObject({ length, angle });
  });

  it('keeps other heads, those of very thick lines, and a line whose ends meet', () => {
    expect(stretch('none', 'open-triangle', [[0, 0], [200, 0]], 'straight', 8)[1]).toBe('M 1 1 L 2 2 L 3 1');
    expect(stretch('none', 'single-slash', [[0, 0], [200, 0]])[1]).toBe('M 1 1 L 2 2 L 3 1');
    expect(stretch('none', 'open-triangle', [[5, 5], [5, 5]])[1]).toBe('M 1 1 L 2 2 L 3 1');
  });

  it('leaves the outline of a selected arrow alone', () => {
    const svg = createSvg();
    svg.innerHTML = '<g><path d="M 0 0 L 9 9" /></g>';
    const line = { id: 'a', type: 'arrow-line', shape: 'curve', source: { marker: 'open-triangle' }, target: { marker: 'open-triangle' } };
    stretchArrowheads(svg as unknown as SVGGElement, line as never, [[0, 0], [200, 0]]);
    expect(svg.querySelector('path')!.getAttribute('d')).toBe('M 0 0 L 9 9');
  });
});
