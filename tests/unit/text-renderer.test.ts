import { describe, expect, it } from 'vitest';
import type { Element } from 'slate';
import { normalizeTextValue } from '@/features/board/plugins/add-text-renderer';

const BLANK = { children: [{ text: '' }] };

describe('normalizeTextValue', () => {
  it.each([
    ['undefined', undefined, BLANK],
    ['null', null, BLANK],
    ['missing children', {}, BLANK],
    ['non-array children', { children: 'x' }, BLANK],
    ['empty children', { children: [] }, BLANK],
    ["Plait's default text", { align: 'center', children: [{ text: '文本' }] }, { align: 'center', ...BLANK }],
    ['null children', { children: [null, { text: 'a' }] }, { children: [{ text: '' }, { text: 'a' }] }],
  ])('repairs %s', (_name, input, expected) => {
    expect(normalizeTextValue(input as unknown as Element)).toEqual(expected);
  });

  it('returns valid text by reference, so the editor is not reset', () => {
    const text = { align: 'center', children: [{ text: 'a', bold: true }, { text: 'b' }] } as unknown as Element;
    expect(normalizeTextValue(text)).toBe(text);
  });
});
