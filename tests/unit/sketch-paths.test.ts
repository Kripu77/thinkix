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

it('keeps the tight bend of a short curve', () => {
  const bend = Array.from({ length: 41 }, (_, index): [number, number] => [20 * Math.sin((index * Math.PI) / 40), index]);
  const curve = createRoughSVGProxy(rough.svg(createSvg())).curve(bend, { stroke: '#000000' });
  const numbers = curve.querySelector('path')!.getAttribute('d')!.match(/-?[\d.]+/g)!.map(Number);
  expect(Math.max(...numbers.filter((_, index) => index % 2 === 0))).toBeGreaterThan(17);
});

it('keeps the fill of a closed line, and adds none to an open one', () => {
  const svg = createSvg();
  svg.innerHTML = `
    <g><path d="M 0 0 L 90 0 L 90 90 L 0 0" fill="#ffec99" stroke="#000000" stroke-width="2" /></g>
    <g><path d="M 0 0 L 90 0" fill="none" stroke="#000000" stroke-width="2" /></g>`;
  sketchPlainPaths(svg as unknown as SVGGElement, createRoughSVGProxy(rough.svg(svg)));
  const fills = [...svg.querySelectorAll('path')].map((path) => path.getAttribute('fill'));
  expect(fills).toEqual(['#ffec99', 'none', 'none']);
});

it('fills an arrowhead exactly, under one stroke', () => {
  const svg = createSvg();
  svg.innerHTML = '<g><path d="M 0 0 L 20 0 L 20 20 Z" fill="#000000" stroke="#000000" stroke-width="2" /></g>';
  sketchPlainPaths(svg as unknown as SVGGElement, createRoughSVGProxy(rough.svg(svg)));
  const [fill, outline] = [...svg.querySelectorAll('path')].map((path) => path.getAttribute('d')!);
  expect(fill).toMatch(/^M0 0 C\S+ 0, \S+ 0, 20 0 /);
  expect(outline.match(/C/g)).toHaveLength(3);
});
