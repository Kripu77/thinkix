import { describe, it, expect } from 'vitest';
import type { PlaitElement } from '@plait/core';
import { describeBoard } from '@thinkix/board-tools/describe';
import {
  normalizeElementReference,
  serializeOutline,
  serializeElement,
  serializeWithPlace,
} from '@thinkix/board-tools/serializer';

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
      'shape:s rectangle "Box"',
      'shape:s rectangle "Box" at 100,200 size 200x200',
    ],
    [
      shape('s', 'Go', { shape: 'terminal', points: POINTS }),
      'shape:s pill "Go"',
      'shape:s pill "Go" at 100,200 size 200x200',
    ],
    [
      shape('n', 'Note', { fill: '#FFEAA7', points: POINTS }),
      'sticky:n "Note" color:yellow',
      'sticky:n "Note" at 100,200 size 200x200 color:yellow',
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
      'text:t "Bold plain" at 100,200 size 200x200 bold fontSize:20 class:Trip group:g',
    ],
    [
      mind('m1', 'mindmap', 'Root', [branch]),
      'mind:m1 "Root" children:1',
      'mind:m1\n  root: "Root"\n  children: 1\n    - mind:m2 "Branch"\n      - mind:m3 "Leaf"',
    ],
    [branch, 'mind:m2 "Branch" children:1', 'mind:m2\n  root: "Branch"\n  children: 1\n    - mind:m3 "Leaf"'],
    [
      element('m4', 'mind_child', { data: { topic: { children: [{ text: 'Logo' }] }, image: { url: 'data:' } }, children: [] }),
      'mind:m4 "Logo" with an image children:0',
      'mind:m4\n  root: "Logo" with an image',
    ],
    [
      element('m5', 'mind_child', { data: { topic: { children: [{ text: 'Trip' }] }, image: { url: '/a', video: { id: 'YE7VzlLtp-4' } } }, children: [] }),
      'mind:m5 "Trip" with a video children:0',
      'mind:m5\n  root: "Trip" with a video',
    ],
    [element('i', 'image', { points: POINTS }), 'image:i', 'image:i at 100,200 size 200x200'],
    [
      element('f', 'frame', { name: 'Kick off', order: 'a0', points: POINTS }),
      'frame:f "Kick off"',
      'frame:f "Kick off" at 100,200 size 200x200',
    ],
    [
      shape('s', 'In', { points: POINTS, frameId: 'f' }),
      'shape:s rectangle "In" frame:f',
      'shape:s rectangle "In" at 100,200 size 200x200 frame:f',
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

const at = (x: number, y: number, width: number, height: number) => ({
  points: [[x, y], [x + width, y + height]],
});
const label = (id: string, text: string, place: object, marks: object = {}) =>
  element(id, 'geometry', { shape: 'text', text: { children: [{ text, ...marks }] }, ...place });
const note = (id: string, text: string, place: object) => shape(id, text, { fill: '#FFEAA7', ...place });

const plan = [
  note('late', 'Dinner', at(110, 300, 180, 120)),
  label('evening', 'Evening', at(0, 350, 60, 20)),
  shape('day2', 'Day 2', at(320, 50, 200, 500)),
  note('zoo', 'Zoo', at(330, 100, 180, 120)),
  label('morning', 'Morning', at(0, 150, 60, 20)),
  shape('day1', '', at(100, 50, 200, 500)),
  note('ferry', 'Ferry', at(110, 100, 180, 120)),
  label('heading', '\ue108\u2002Day 1', at(110, 60, 50, 20)),
  note('half', 'Half in', at(450, 300, 180, 120)),
  element('title', 'geometry', { shape: 'text', text: { children: [{ text: '\ue108\u2002' }, { text: 'Trip', bold: true }] }, ...at(0, 0, 100, 30) }),
];

const flow = [
  shape('a', 'a', at(2000, 0, 100, 100)),
  shape('b', 'b', at(2200, 0, 100, 100)),
  element('l', 'arrow-line', { source: { boundId: 'a' }, target: { boundId: 'b' }, points: [[2100, 50], [2200, 50]] }),
];

const messy = [
  shape('tilted', 'Tilted', { ...at(0, 0, 400, 100), angle: 1 }),
  note('over', 'Over it', at(150, 30, 60, 40)),
  shape('twin1', 'Twin', at(0, 400, 100, 100)),
  shape('twin2', 'Twin', at(0, 400, 100, 100)),
  shape('outer', '', at(200, 300, 400, 400)),
  shape('inner', '', at(220, 320, 200, 200)),
  note('deep', 'Deep', at(230, 330, 50, 50)),
  mind('map', 'mindmap', 'Ideas', []),
  element('stroke', 'vector-line', { points: [[440, 350], [460, 400]] }),
  label('left', 'Left', at(100, 600, 40, 20)),
  label('alsoLeft', 'Also left', at(150, 600, 40, 20)),
  note('unclear', 'Which row?', at(450, 560, 100, 100)),
  shape('beside', '', at(500, 320, 300, 100)),
  note('between', 'On both', at(520, 340, 60, 40)),
];
(messy[7] as PlaitElement).points = [[300, 650]];

describe('a board read as laid out', () => {
  it.each<[string, PlaitElement[], string, string[]]>([
    [
      'a titled plan: what each box holds, in reading order, and the row each note is level with',
      plan,
      '“Trip”',
      [
        'text:title "Trip"',
        'text:morning "Morning"',
        'shape:day1 rectangle',
        '  text:heading "Day 1"',
        '  sticky:ferry "Ferry" color:yellow row:"Morning"',
        '  sticky:late "Dinner" color:yellow row:"Evening"',
        'shape:day2 rectangle "Day 2"',
        '  sticky:zoo "Zoo" color:yellow row:"Morning"',
        'text:evening "Evening"',
        'sticky:half "Half in" color:yellow row:"Evening"',
      ],
    ],
    [
      'drawings apart from each other, each with its own arrows',
      [...plan, ...flow, mind('m', 'mindmap', 'Root', [])],
      '“Trip”, 1 diagram, and “Root”',
      ['shape:a rectangle "a"', 'shape:b rectangle "b"', 'line:l id:a -> id:b', '', 'mind:m "Root" children:0'],
    ],
    [
      'a messy board: nothing is claimed that is not clearly so',
      messy,
      '6 shapes, 4 notes, 1 line, 2 labels, and 1 mind map',
      [
        'shape:tilted rectangle "Tilted"',
        'sticky:over "Over it" color:yellow',
        'shape:twin1 rectangle "Twin"',
        'shape:twin2 rectangle "Twin"',
        'shape:outer rectangle',
        '  shape:inner rectangle',
        '    sticky:deep "Deep" color:yellow',
        '  line:stroke (unconnected)',
        '  sticky:unclear "Which row?" color:yellow',
        'shape:beside rectangle',
        'sticky:between "On both" color:yellow',
        'text:left "Left"',
        'text:alsoLeft "Also left"',
        'mind:map "Ideas" children:0',
      ],
    ],
    [
      'a slide: what the frame holds',
      [element('f', 'frame', { name: 'Kick off', order: 'a0', ...at(1900, -100, 500, 300) }), ...flow],
      '“Kick off” and 1 diagram',
      ['frame:f "Kick off"', '  shape:a rectangle "a"', '  shape:b rectangle "b"', 'line:l id:a -> id:b'],
    ],
    ['an empty board', [], '', ['']],
  ])('reads %s', (_, elements, row, lines) => {
    expect(describeBoard(elements)).toBe(row);
    expect(serializeOutline(elements).split('\n').slice(-lines.length)).toEqual(lines);
  });

  it('never lets the words of one thing look like another', () => {
    const fake = 'a"\nshape:fake rectangle "b';
    const elements = [
      element('f', 'frame', { name: fake, order: 'a0', ...at(0, 0, 500, 300) }),
      shape('real', fake, at(10, 10, 100, 60)),
    ];
    const quoted = JSON.stringify(fake);
    expect(serializeOutline(elements)).toBe(`frame:f ${quoted}\n  shape:real rectangle ${quoted}`);
  });

  it('gives a big board in pages of 100', () => {
    const boxes = Array.from({ length: 250 }, (_, index) => shape(`s${index}`, 'box', at(index * 10, 0, 5, 5)));
    const pages = [1, 2, 3, 4].map((page) => serializeOutline(boxes, page));
    expect(pages.map((page) => page.match(/shape:/g)?.length ?? 0)).toEqual([100, 100, 50, 0]);
    expect(new Set(pages.join('\n').match(/shape:\S+/g)).size).toBe(250);
    expect(pages.map((page) => page.split('\n').at(-1)?.startsWith('...'))).toEqual([true, true, false, false]);
    expect(pages[0].split('\n').at(-1)).toBe('... (150 more elements: ls --page 2)');
  });

  it('says where an element sits', () => {
    expect(serializeWithPlace([plan[6], plan[5]], plan, 'full')).toEqual([
      'sticky:ferry "Ferry" at 110,100 size 180x120 color:yellow row:"Morning"\n  in shape:day1 "Day 1"',
      'shape:day1 rectangle at 100,50 size 200x500',
    ]);
  });
});
