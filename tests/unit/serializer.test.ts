import { describe, it, expect } from 'vitest';
import type { PlaitElement } from '@plait/core';
import {
  groupElementsByDiagram,
  normalizeElementReference,
  serializeElement,
  serializeElementsGrouped,
  serializeWithDiagram,
} from '@/features/agent/tools/serializer';

const element = (id: string, type: string, props: Record<string, unknown> = {}) =>
  ({ id, type, ...props }) as PlaitElement;

const shape = (id: string, text = id, props: Record<string, unknown> = {}) =>
  element(id, 'geometry', { shape: 'rectangle', text: { children: [{ text }] }, ...props });

const mind = (id: string, type: string, text: string, children: PlaitElement[] = []) =>
  element(id, type, { data: { topic: { children: [{ text }] } }, children });

const line = (id: string, source?: string, target?: string) =>
  element(id, 'arrow-line', { source: { boundId: source }, target: { boundId: target } });

const POINTS = [[300, 400], [100, 200]];
const branch = mind('m2', 'mind_child', 'Branch', [mind('m3', 'mind_child', 'Leaf')]);

describe('serializeElement', () => {
  it.each<[PlaitElement, string, string]>([
    [
      shape('s', 'Box', { points: POINTS }),
      'shape:s rect "Box"',
      'shape:s rect "Box" at 100,200 size 200x200',
    ],
    [
      shape('s', 'Go', { shape: 'terminal', points: POINTS }),
      'shape:s terminal "Go"',
      'shape:s terminal "Go" at 100,200 size 200x200',
    ],
    [
      shape('n', 'Note', { fill: '#FFEAA7', points: POINTS }),
      'sticky:n "Note" color:yellow',
      'sticky:n "Note" at 100,200 color:yellow',
    ],
    [
      element('t', 'geometry', {
        shape: 'text',
        points: POINTS,
        text: { children: [{ text: 'Bold ', bold: true, 'font-size': 20 }, { text: 'plain' }] },
        groupId: 'g',
        metadata: { classId: 'Trip' },
      }),
      'text:t "Bold plain" class:Trip',
      'text:t "Bold plain" at 100,200 bold fontSize:20 class:Trip group:g',
    ],
    [
      mind('m1', 'mindmap', 'Root', [branch]),
      'mind:m1 "Root" children:1',
      'mind:m1\n  root: "Root"\n  children: 1\n    - mind:m2 "Branch"\n      - mind:m3 "Leaf"',
    ],
    [branch, 'mind:m2 "Branch" children:1', 'mind:m2\n  root: "Branch"\n  children: 1\n    - mind:m3 "Leaf"'],
    [
      element('f', 'frame', { name: 'Kick off', order: 'a0', points: POINTS }),
      'frame:f "Kick off"',
      'frame:f "Kick off" at 100,200 size 200x200',
    ],
    [
      shape('s', 'In', { points: POINTS, frameId: 'f' }),
      'shape:s rect "In" frame:f',
      'shape:s rect "In" at 100,200 size 200x200 frame:f',
    ],
    [line('l', 'a', 'b'), 'line:l id:a -> id:b', 'line:l id:a -> id:b'],
    [line('l'), 'line:l (unconnected)', 'line:l (unconnected)'],
  ])('serializes %j', (target, summary, full) => {
    expect(serializeElement(target, 'summary', [])).toBe(summary);
    expect(serializeElement(target, 'full', [])).toBe(full);
  });
});

describe('normalizeElementReference', () => {
  it.each([
    ['mind:abc', 'abc'],
    ['abc', 'abc'],
    ['other:abc', 'other:abc'],
    [':abc', ':abc'],
  ])('resolves %s to %s', (reference, id) => {
    expect(normalizeElementReference(reference)).toBe(id);
  });
});

describe('grouped output', () => {
  const connected = [shape('a'), shape('b'), line('l', 'a', 'b')];

  it('lists diagrams, then standalone elements, then mind maps', () => {
    const output = serializeElementsGrouped([
      mind('m', 'mindmap', 'Root'),
      shape('n', 'Note', { fill: '#FFEAA7' }),
      ...connected,
    ]);
    expect(output.split('\n')).toEqual([
      'diagram:a (2 shapes, 1 line)',
      '  shapes:',
      '    shape:a rect "a"',
      '    shape:b rect "b"',
      '  lines:',
      '    line:l id:a -> id:b',
      'sticky:n "Note" color:yellow',
      'mind:m "Root" children:0',
    ]);
  });

  it('puts a sticky connected to a shape in the diagram', () => {
    const { diagrams, standalone } = groupElementsByDiagram([
      shape('a'),
      shape('n', 'Note', { fill: '#FFEAA7' }),
      line('l', 'a', 'n'),
    ]);
    expect(diagrams[0].other.map(({ id }) => id)).toEqual(['n']);
    expect(standalone).toEqual([]);
  });

  it.each([
    [100, null],
    [150, '... (50 more elements)'],
  ])('lists at most 100 of %d elements', (count, notice) => {
    const boxes = Array.from({ length: count - 1 }, (_, index) => shape(`s${index}`));
    const output = serializeElementsGrouped([...boxes, line('l', 's0', 's1')]);
    expect(output.match(/(shape|line):/g)).toHaveLength(100);
    if (notice) expect(output.split('\n').at(-1)).toBe(notice);
    else expect(output).not.toContain('more elements');
  });

  it('names the diagram an element belongs to', () => {
    expect(serializeWithDiagram([connected[0], shape('alone')], connected)).toEqual([
      'shape:a rect "a"\n  in diagram:a (2 shapes, 1 line)',
      'shape:alone rect "alone"',
    ]);
  });
});
