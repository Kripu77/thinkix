import { NODE_TO_INDEX, type PlaitElement, type Point } from '@plait/core';
import { createScribbleElement } from '@thinkix/board-tools/elements/scribble';
import rough from 'roughjs';
import { afterEach, describe, expect, it } from 'vitest';
import { stretchArrowheads } from '@/features/board/plugins/handdrawn-mode/arrowheads';
import { createRoughSVGProxy, setCurrentDrawingElement } from '@/features/board/plugins/handdrawn-mode/helpers';
import { getSoftPath } from '@/features/board/plugins/handdrawn-mode/soft-corners';

const createSvg = () => document.createElementNS('http://www.w3.org/2000/svg', 'svg');
const readNumbers = (path: string) => path.match(/-?\d+(\.\d+)?/g)!.map(Number);

it('draws ink where the pen went, so a growing stroke holds still', () => {
  const points = Array.from({ length: 80 }, (_, x): Point => [x * 4, Math.sin(x / 9) * 50]);
  const plain = rough.svg(createSvg(), { options: { roughness: 0 } });
  const options = { stroke: '#000000', strokeWidth: 2 };
  const previous = setCurrentDrawingElement(createScribbleElement(points));
  const ink = createRoughSVGProxy(plain).curve(points, options);
  setCurrentDrawingElement(previous);
  expect(ink.innerHTML).toBe(plain.curve(points, options).innerHTML);
});

it('holds the wobble of a shape still until it is on the board', () => {
  const draw = (id: string, isOnBoard: boolean) => {
    const element = { id, type: 'geometry', points: [[0, 0], [90, 90]] } as PlaitElement;
    if (isOnBoard) NODE_TO_INDEX.set(element, 0);
    const previous = setCurrentDrawingElement(element);
    const shape = createRoughSVGProxy(rough.svg(createSvg())).rectangle(0, 0, 90, 90, { stroke: '#000000' });
    setCurrentDrawingElement(previous);
    return shape.innerHTML;
  };
  expect(draw('first move', false)).toBe(draw('second move', false));
  expect(draw('one', true)).not.toBe(draw('two', true));
});

describe('soft corners', () => {
  const geometry = (shape: string, points: Point[]) => ({ id: 'a', type: 'geometry', shape, points }) as PlaitElement;
  afterEach(() => void setCurrentDrawingElement(null));

  it('rounds a quarter of the short side, and 32 at most', () => {
    const small = getSoftPath(geometry('roundRectangle', [[0, 0], [102, 62]]), 2)!;
    expect(readNumbers(small).slice(0, 2)).toEqual([16, 1]);
    const large = getSoftPath(geometry('roundRectangle', [[0, 0], [1002, 802]]), 2)!;
    expect(readNumbers(large).slice(0, 2)).toEqual([33, 1]);
  });

  it('softens the points of a diamond, and leaves other shapes alone', () => {
    expect(getSoftPath(geometry('diamond', [[0, 0], [82, 42]]), 2)).toContain('C 41 1 41 1');
    expect(getSoftPath(geometry('rectangle', [[0, 0], [82, 42]]), 2)).toBeNull();
  });

  it('draws a soft diamond with its fill', () => {
    setCurrentDrawingElement(geometry('diamond', [[0, 0], [82, 42]]));
    const options = { stroke: '#000000', strokeWidth: 2, fill: '#ffec99', fillStyle: 'solid' };
    const diamond = createRoughSVGProxy(rough.svg(createSvg())).polygon([[41, 1], [81, 21], [41, 41], [1, 21]], options);
    const paths = [...diamond.querySelectorAll('path')];
    expect(paths.map((path) => path.getAttribute('fill'))).toEqual(['#ffec99', 'none']);
    expect(paths[1].getAttribute('d')!.match(/C/g)!.length).toBeGreaterThan(8);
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
    const [x, y, tipX, tipY] = readNumbers(path);
    return { length: Math.round(Math.hypot(x - tipX, y - tipY)), tip: [tipX, tipY] };
  };

  it('opens a long arrowhead at its own end, and leaves the line alone', () => {
    const [line, start, end] = stretch('solid-triangle', 'open-triangle', [[0, 0], [200, 0]]);
    expect(line).toBe('M 0 0 L 9 9');
    expect(measureHead(start)).toEqual({ length: 15, tip: [0, 0] });
    expect(measureHead(end)).toEqual({ length: 25, tip: [200, 0] });
    expect([start.endsWith('Z'), end.endsWith('Z')]).toEqual([true, false]);
  });

  it.each([
    ['a short arrow', [[0, 0], [30, 0]], 'straight', 2, 15],
    ['a short last stretch', [[0, 0], [200, 0], [200, 36]], 'elbow', 2, 18],
    ['a curve of tiny steps', Array.from({ length: 101 }, (_, x) => [x * 2, 0]), 'curve', 2, 25],
    ['a tiny arrow', [[0, 0], [6, 0]], 'straight', 2, 10],
  ] as [string, Point[], string, number, number][])('fits %s', (_, points, shape, strokeWidth, length) => {
    expect(measureHead(stretch('none', 'open-triangle', points, shape, strokeWidth)[1]).length).toBe(length);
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
