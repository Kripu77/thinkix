import rough from 'roughjs';
import { expect, it } from 'vitest';
import { createRoughSVGProxy, sketchPlainPaths } from '@/features/board/plugins/handdrawn-mode/helpers';

const createSvg = () => document.createElementNS('http://www.w3.org/2000/svg', 'svg');

it('sketches a curve of many tiny steps in a few long strokes', () => {
  const steps = Array.from({ length: 201 }, (_, index): [number, number] => [index, Math.sin(index / 30) * 40]);
  const curve = createRoughSVGProxy(rough.svg(createSvg())).curve(steps, { stroke: '#000000' });
  const strokes = curve.querySelector('path')!.getAttribute('d')!.match(/C/g)!;
  expect(strokes.length).toBeLessThan(30);
});

it('keeps the hook at the end of a long curve', () => {
  const straight = Array.from({ length: 101 }, (_, index): [number, number] => [index * 4, 0]);
  const hook = Array.from({ length: 31 }, (_, index): [number, number] => {
    const turn = (index * Math.PI) / 30;
    return [400 + 15 * Math.sin(turn), 15 - 15 * Math.cos(turn)];
  });
  const curve = createRoughSVGProxy(rough.svg(createSvg())).curve([...straight, ...hook], { stroke: '#000000' });
  const ends = [...curve.querySelector('path')!.getAttribute('d')!.matchAll(/, (-?[\d.]+) -?[\d.]+ /g)];
  expect(Math.max(...ends.map(([, x]) => Number(x)))).toBeGreaterThan(411);
});

it('sketches a closed curve in a few long strokes, with its fill', () => {
  const svg = createSvg();
  const steps = Array.from({ length: 121 }, (_, index) => `${100 * Math.cos((index * Math.PI) / 60)} ${100 * Math.sin((index * Math.PI) / 60)}`);
  svg.innerHTML = `<g><path d="M ${steps.join(' L ')}" fill="#ffec99" stroke="#000000" stroke-width="2" /></g>`;
  sketchPlainPaths(svg as unknown as SVGGElement, createRoughSVGProxy(rough.svg(svg)), true);
  const [fill, outline] = svg.querySelectorAll('path');
  expect(fill.getAttribute('fill')).toBe('#ffec99');
  expect(outline.getAttribute('d')!.match(/C/g)!.length).toBeLessThan(50);
});

it('keeps the fill of a closed line, and adds none to an open one', () => {
  const svg = createSvg();
  svg.innerHTML = `
    <g><path d="M 0 0 L 90 0 L 90 90 L 0 0" fill="#ffec99" stroke="#000000" stroke-width="2" /></g>
    <g><path d="M 0 0 L 90 0" fill="none" stroke="#000000" stroke-width="2" /></g>`;
  sketchPlainPaths(svg as unknown as SVGGElement, createRoughSVGProxy(rough.svg(svg)), false);
  const fills = [...svg.querySelectorAll('path')].map((path) => path.getAttribute('fill'));
  expect(fills).toEqual(['#ffec99', 'none', 'none']);
});

it('fills an arrowhead exactly, under one stroke', () => {
  const svg = createSvg();
  svg.innerHTML = '<g><path d="M 0 0 L 20 0 L 20 20 Z" fill="#000000" stroke="#000000" stroke-width="2" /></g>';
  sketchPlainPaths(svg as unknown as SVGGElement, createRoughSVGProxy(rough.svg(svg)), false);
  const [fill, outline] = [...svg.querySelectorAll('path')].map((path) => path.getAttribute('d')!);
  expect(fill).toMatch(/^M0 0 C\S+ 0, \S+ 0, 20 0 /);
  expect(outline.match(/C/g)).toHaveLength(3);
});
