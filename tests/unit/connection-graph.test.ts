import { describe, it, expect } from 'vitest';
import type { PlaitElement } from '@plait/core';
import { detectDiagrams } from '@/features/agent/tools/connection-graph';

type Points = [[number, number], [number, number]];

const box = (id: string, y?: number, x = 100) =>
  ({
    id,
    type: 'geometry',
    ...(y !== undefined && { points: [[x, y], [x + 100, y + 100]] }),
  }) as PlaitElement;

const boundLine = (id: string, source?: string, target?: string) =>
  ({
    id,
    type: 'arrow-line',
    source: { boundId: source },
    target: { boundId: target },
  }) as PlaitElement;

const freeLine = (id: string, points: Points) =>
  ({ id, type: 'arrow-line', points, source: {}, target: {} }) as PlaitElement;

const idsOf = (elements: PlaitElement[]) =>
  detectDiagrams(elements).map(({ elementIds }) => [...elementIds].sort());

describe('detectDiagrams', () => {
  it.each<[string, PlaitElement[], string[][]]>([
    ['nothing on an empty board', [], []],
    ['nothing without lines', [box('a', 100), box('b', 300)], []],
    ['nothing for a line bound at one end', [box('a'), boundLine('l', 'a')], []],
    ['nothing for a self loop', [box('a'), boundLine('l', 'a', 'a')], []],
    [
      'a chain of bound shapes',
      [box('a'), box('b'), box('c'), boundLine('l1', 'a', 'b'), boundLine('l2', 'b', 'c')],
      [['a', 'b', 'c', 'l1', 'l2']],
    ],
    [
      'separate diagrams',
      [box('a'), box('b'), box('c'), box('d'), boundLine('l1', 'a', 'b'), boundLine('l2', 'c', 'd')],
      [['a', 'b', 'l1'], ['c', 'd', 'l2']],
    ],
    [
      'unbound lines by proximity',
      [box('a', 100), box('b', 400), freeLine('l', [[150, 215], [150, 385]])],
      [['a', 'b', 'l']],
    ],
    [
      'nothing for an unbound line away from every shape',
      [box('a', 100), box('b', 400), freeLine('l', [[900, 900], [950, 950]])],
      [],
    ],
    [
      'bound and nearby lines in one diagram',
      [box('a', 100), box('b', 300), box('c', 500), boundLine('l1', 'a', 'b'), freeLine('l2', [[150, 400], [150, 500]])],
      [['a', 'b', 'c', 'l1', 'l2']],
    ],
  ])('finds %s', (_, elements, expected) => {
    expect(idsOf(elements)).toEqual(expected);
  });

  it('keeps the same diagram id between calls', () => {
    const elements = [box('a'), box('b'), boundLine('l', 'a', 'b')];
    expect(detectDiagrams(elements)[0].id).toBe(detectDiagrams(elements)[0].id);
  });
});
