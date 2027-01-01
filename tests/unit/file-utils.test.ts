import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlaitBoard } from '@plait/core';
import { fileOpen, fileSave } from 'browser-fs-access';
import {
  loadBoardFromFile,
  sanitizeFileName,
  saveBoardToFile,
  serializeBoard,
} from '@thinkix/file-utils';

const linked = { children: [{ url: 'https://example.com/', src: 'data:image/png;base64,AAAA', text: '\ue288\u2002' }, { text: 'Hi' }] };
const element = { id: 'a', type: 'geometry', points: [[0, 0], [10, 10]], text: linked };
const board = {
  children: [element],
  viewport: { zoom: 1 },
  theme: { themeColorMode: 'dark' },
  drawElement: ({ element: { type } }: { element: { type: string } }) => {
    if (type === 'unknown') throw new Error('cannot resolve');
  },
} as unknown as PlaitBoard;

function openFile(contents: unknown) {
  const text = typeof contents === 'string' ? contents : JSON.stringify(contents);
  vi.mocked(fileOpen).mockResolvedValue(new File([text], 'board.thinkix') as never);
  return loadBoardFromFile(board, false);
}

const boardFile = (overrides = {}) => ({
  type: 'thinkix',
  elements: [element],
  viewport: { zoom: 2 },
  ...overrides,
});
const withElement = (overrides: object) =>
  boardFile({ elements: [{ ...element, ...overrides }] });

describe('loadBoardFromFile', () => {
  beforeEach(() => vi.mocked(fileOpen).mockReset());

  it('opens what serializeBoard wrote', async () => {
    const file = await openFile(serializeBoard(board));
    expect(file).toMatchObject({
      elements: board.children,
      viewport: board.viewport,
      theme: board.theme,
    });
  });

  it.each([
    ['broken JSON', '{'],
    ['another file type', { type: 'other', elements: [] }],
    ['missing elements', boardFile({ elements: undefined })],
    ['a null element', boardFile({ elements: [null] })],
    ['an element without an id', withElement({ id: undefined })],
    ['an element without points', withElement({ points: undefined })],
    ['a point that is not a number', withElement({ points: [[0, null]] })],
    ['a node offset that is not a point', withElement({ offset: ['left', 0] })],
    ['a broken nested element', withElement({ children: [{}] })],
    ['an element no plugin draws', withElement({ type: 'unknown' })],
    ['a script link', withElement({ text: { children: [{ url: 'javascript:alert(1)' }] } })],
    ['a disguised script link', withElement({ url: ' java\nscript:alert(1)' })],
    ['a fill that fetches', withElement({ fill: 'url(https://evil.example/x)' })],
    ['an outline that fetches', withElement({ strokeColor: 'URL("//evil.example/x")' })],
    ['a disguised fetching fill', withElement({ fill: 'u\\72l(https://evil.example/x)' })],
    ['a mind map branch that fetches', withElement({ branchColor: 'image-set("https://evil.example/x" 1x)' })],
    ['a mixed colour that fetches', withElement({ fill: 'color-mix(in srgb, url(//evil.example/x), red)' })],
    ['a mixed colour that reads a variable', withElement({ fill: 'color-mix(in srgb, rgb(var(--x)), red)' })],
    ['an HTML data link', withElement({ url: 'data:text/html,<script>' })],
  ])('rejects %s', async (_, contents) => {
    await expect(openFile(contents)).rejects.toThrow();
  });

  it.each(['https://a.co', 'localhost:3000', '/docs', 'mailto:a@b.co', 'data:image/png;base64,AA'])(
    'keeps the link %s',
    async (url) => {
      expect((await openFile(withElement({ url })))?.elements[0].url).toBe(url);
    },
  );

  it.each([
    '',
    'none',
    'transparent',
    '#fff',
    '#FFEAA780',
    'rgba(16, 185, 129, 0.1)',
    'rgb(0 0 0 / 50%)',
    'color-mix(in srgb, currentColor 65%, transparent)',
    'color-mix(in oklch, rgb(0 0 0 / 50%) 12.5%, #fff)',
  ])('keeps the colour %j, and text about url(…)', async (fill) => {
    const text = { children: [{ text: 'url(https://a.co)', color: fill }] };
    expect((await openFile(withElement({ fill, text })))?.elements[0]).toMatchObject({ fill, text });
  });

  it.each([null, {}, { zoom: 0 }, { zoom: '2' }])('resets the viewport %j', async (viewport) => {
    expect((await openFile(boardFile({ viewport })))?.viewport).toEqual({ zoom: 1 });
  });

  it('drops an unknown theme', async () => {
    const file = await openFile(boardFile({ theme: { themeColorMode: 'nope' } }));
    expect(file).not.toHaveProperty('theme');
  });

  it('treats only a cancelled picker as a cancel', async () => {
    vi.mocked(fileOpen).mockRejectedValueOnce(new DOMException('', 'AbortError'));
    await expect(loadBoardFromFile(board, false)).resolves.toBeNull();
    vi.mocked(fileOpen).mockRejectedValueOnce(new DOMException('', 'NotReadableError'));
    await expect(loadBoardFromFile(board, false)).rejects.toThrow();
  });
});

describe('saveBoardToFile', () => {
  it('reports whether the file was written', async () => {
    await expect(saveBoardToFile(board, 'Plan')).resolves.toBe(true);
    vi.mocked(fileSave).mockRejectedValueOnce(new DOMException('', 'AbortError'));
    await expect(saveBoardToFile(board)).resolves.toBe(false);
    vi.mocked(fileSave).mockRejectedValueOnce(new Error('disk full'));
    await expect(saveBoardToFile(board)).rejects.toThrow('disk full');
  });
});

it.each([
  ['  My-Board_1 ', 'My-Board_1'],
  ['../a:b*c', 'abc'],
  ['会议 план', '会议 план'],
  ['@#$%', 'board'],
])('sanitizes the file name %j', (name, expected) => {
  expect(sanitizeFileName(name)).toBe(expected);
});
