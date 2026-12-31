import { describe, expect, it } from 'vitest';
import type { PlaitElement } from '@plait/core';
import type { BoardThemeMode } from '@thinkix/shared';
import { syncElementsForBoardTheme } from '@thinkix/board-tools/elements/theme-elements';

type Fields = Record<string, unknown>;

const shape = (fields: Fields = {}, color?: string) => ({
  id: 'shape',
  type: 'geometry',
  shape: 'rectangle',
  strokeColor: '#9370db',
  text: { children: [{ text: 'Box', ...(color && { color }) }] },
  ...fields,
});
const mind = (fields: Fields = {}) => ({
  id: 'mind',
  type: 'mindmap',
  data: { topic: { children: [{ text: 'Root' }] } },
  ...fields,
});

function sync(element: Fields, theme: BoardThemeMode) {
  return syncElementsForBoardTheme([element as PlaitElement], theme)[0];
}

describe('syncElementsForBoardTheme', () => {
  it.each<[string, Fields, BoardThemeMode, Fields]>([
    ['default ink on a dark board', shape({ strokeColor: '#000' }, 'rgb(0, 0, 0)'), 'dark', { strokeColor: '#e5e7eb', text: { children: [{ color: '#f8fafc' }] } }],
    ['default ink back on a light board', shape({ strokeColor: '#e5e7eb' }, '#f8fafc'), 'default', { strokeColor: '#000000', text: { children: [{ color: '#000000' }] } }],
    ['faded default ink on a dark board', shape({ strokeColor: 'rgba(0, 0, 0, 0.4)' }, 'rgba(0, 0, 0, 0.4)'), 'dark', { strokeColor: 'rgba(229, 231, 235, 0.4)', text: { children: [{ color: 'rgba(248, 250, 252, 0.4)' }] } }],
    ['faded default ink back on a light board', shape({ strokeColor: 'rgba(229, 231, 235, 0.4)' }, 'rgba(248, 250, 252, 0.4)'), 'default', { strokeColor: 'rgba(0, 0, 0, 0.4)', text: { children: [{ color: 'rgba(0, 0, 0, 0.4)' }] } }],
    ['a missing stroke', shape({ strokeColor: undefined }), 'starry', { strokeColor: '#e5e7eb' }],
    ['a default fill', shape({ fill: '#ECECFF' }), 'starry', { fill: '#1f3f60', text: { children: [{ color: '#f8fafc' }] } }],
    ['text on a custom light fill', shape({ fill: '#bbf7d0' }), 'dark', { fill: '#bbf7d0', text: { children: [{ color: '#000000' }] } }],
    ['text on a custom dark fill', shape({ fill: '#1e293b' }), 'default', { fill: '#1e293b', text: { children: [{ color: '#f8fafc' }] } }],
    ['a custom text colour', shape({ fill: '#bbf7d0' }, '#ff00aa'), 'dark', { text: { children: [{ color: '#ff00aa' }] } }],
    ['a translucent fill', shape({ fill: 'rgba(255, 255, 255, 0.5)' }), 'dark', { fill: 'rgba(255, 255, 255, 0.5)' }],
    ['text on a pale tint', shape({ fill: 'rgba(16, 185, 129, 0.14)' }, '#f8fafc'), 'default', { text: { children: [{ color: '#000000' }] } }],
    ['a dark fill from an older board', shape({ fill: '#1f2937' }), 'dark', { fill: '#181b26' }],
    ['a mind root without a fill', mind({ isRoot: true }), 'starry', { fill: '#17344b' }],
    ['a dark mind root on a light board', mind({ isRoot: true, fill: '#1f2937' }), 'default', { fill: '#f5f5f5' }],
    ['a mind topic on a custom fill', mind({ fill: '#bbf7d0' }), 'dark', { data: { topic: { children: [{ color: '#000000' }] } } }],
    ['a line label', { id: 'line', type: 'line', texts: [{ text: { children: [{ text: 'a', color: '#000000' }] } }] }, 'dark', { texts: [{ text: { children: [{ color: '#f8fafc' }] } }] }],
    ['a nested child', mind({ children: [shape({ strokeColor: '#000000' })] }), 'dark', { children: [{ strokeColor: '#e5e7eb' }] }],
  ])('handles %s', (_, element, theme, expected) => {
    expect(sync(element, theme)).toMatchObject(expected);
  });

  it('returns the same array when no colour changes', () => {
    const elements = [shape({}, '#ff00aa')] as PlaitElement[];
    expect(syncElementsForBoardTheme(elements, 'starry')).toBe(elements);
  });
});
