// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlaitBoard, PlaitElement, getSelectedElements, toSvgData } from '@plait/core';
import type { BoardBackground } from '@thinkix/shared';
import { exportAsJpg, exportAsPng, exportAsSvg } from '@thinkix/file-utils';

const boardSvg = (width: number, height: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" style="width: ${width}px; height: ${height}px" viewBox="-20,-20,${width + 40},${height + 40}"><g id="content"/></svg>`;

let host: HTMLElement;
let downloads: Array<{ blob: Blob; name: string }>;
let canvases: HTMLCanvasElement[];

function createBoard(grid?: Partial<BoardBackground>, themeColorMode = 'default', children = [{}]) {
  return {
    children,
    theme: { themeColorMode },
    getGridConfig: () => ({ type: 'blank', density: 24, showMajor: false, ...grid }),
  } as unknown as PlaitBoard;
}

async function exportedSvg(board: PlaitBoard) {
  await exportAsSvg(board);
  const text = await downloads[0].blob.text();
  return new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
}

beforeEach(() => {
  host = document.createElement('div');
  downloads = [];
  canvases = [];
  vi.spyOn(PlaitBoard, 'getHost').mockImplementation(
    () => Object.assign(host, { viewBox: { baseVal: { x: 5, y: 6, width: 0, height: 0 } } }) as never,
  );
  vi.mocked(toSvgData).mockResolvedValue(boardSvg(200, 100));
  vi.stubGlobal('Image', class {
    onload?: () => void;
    set src(_: string) {
      queueMicrotask(() => this.onload?.());
    }
  });
  let blob: Blob;
  URL.createObjectURL = vi.fn((value) => ((blob = value as Blob), 'blob:export'));
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push({ blob, name: this.download });
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
    this: HTMLCanvasElement,
    callback,
    type,
  ) {
    canvases.push(this);
    callback(new Blob(['pixels'], { type }));
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('board export', () => {
  it('sizes the image to the padded content so nothing is shrunk', async () => {
    const svg = await exportedSvg(createBoard());
    expect(['viewBox', 'width', 'height', 'style'].map((name) => svg.getAttribute(name))).toEqual([
      '-20 -20 240 140', '240', '140', null,
    ]);
  });

  it('carries the font and text colour of the page, which the image cannot look up', async () => {
    host.style.cssText = 'color: rgb(1, 2, 3); --board-font: Kalam';
    const svg = await exportedSvg(createBoard());
    expect(svg.querySelector('style')?.textContent).toContain(':root{color:rgb(1, 2, 3);--board-font:Kalam}');
  });

  it('exports a horizontal line, which has no height of its own', async () => {
    vi.mocked(toSvgData).mockResolvedValue(boardSvg(200, 0));
    await exportAsPng(createBoard(), true);
    expect(canvases[0]).toMatchObject({ width: 960, height: 160 });
  });

  it('writes real JPEG bytes into a .jpg', async () => {
    await exportAsJpg(createBoard(), 'Plan');
    expect(downloads[0].name).toBe('Plan.jpg');
    expect(downloads[0].blob.type).toBe('image/jpeg');
  });

  it('keeps a huge board inside the canvas limits', async () => {
    vi.mocked(toSvgData).mockResolvedValue(boardSvg(40_000, 9_000));
    await exportAsPng(createBoard(), true);
    const { width, height } = canvases[0];
    expect(width).toBeLessThanOrEqual(16_384);
    expect(width * height).toBeLessThanOrEqual(67_108_864);
    expect(width / height).toBeCloseTo(40_040 / 9_040, 2);
  });

  it('fails loudly when the browser returns no pixels', async () => {
    vi.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementation((callback) => callback(null));
    await expect(exportAsPng(createBoard(), true)).rejects.toThrow('too large');
    expect(downloads).toEqual([]);
  });

  it.each([
    ['a dead blob URL', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['a missing image', () => Promise.resolve({ ok: false } as Response)],
  ])('stops with a message on %s', async (_, respond) => {
    host.innerHTML = '<svg><foreignObject><img src="blob:gone"></foreignObject></svg>';
    vi.stubGlobal('fetch', vi.fn(respond));
    await expect(exportAsPng(createBoard(), true)).rejects.toThrow('image');
  });

  it('ignores broken images outside the selection', async () => {
    host.innerHTML = '<svg><foreignObject><img src="blob:gone"></foreignObject></svg>';
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError())));
    vi.mocked(getSelectedElements).mockReturnValueOnce([{ id: 'a' } as PlaitElement]);
    vi.spyOn(PlaitElement, 'getElementG').mockReturnValue(document.createElement('g') as never);
    await exportAsSvg(createBoard());
    expect(downloads).toHaveLength(1);
  });

  it.each([['svg', exportAsSvg], ['png', (board: PlaitBoard) => exportAsPng(board, true)], ['jpg', exportAsJpg]])(
    'puts what is in a selected frame in the %s',
    async (_, exportBoard) => {
      const frame = { id: 'f', type: 'frame', name: 'f', order: 'a0', points: [[0, 0], [9, 9]] } as PlaitElement;
      const [member, other] = [{ id: 'in', frameId: 'f' }, { id: 'out' }] as PlaitElement[];
      vi.mocked(getSelectedElements).mockReturnValueOnce([frame, member]);
      vi.spyOn(PlaitElement, 'getElementG').mockReturnValue(document.createElement('g') as never);
      const second = { id: 'second', frameId: 'f' } as PlaitElement;
      await exportBoard(createBoard({}, 'default', [frame, member, second, other]));
      expect(vi.mocked(toSvgData).mock.lastCall?.[1]?.elements).toEqual([frame, member, second]);
    },
  );

  it('exports an empty board at a usable size', async () => {
    const svg = await exportedSvg(createBoard({ type: 'dot' }, 'default', []));
    expect(svg.getAttribute('viewBox')).toBe('0 0 1200 800');
    expect(svg.querySelector('circle')).not.toBeNull();
  });

  it.each([
    ['blank', 'default', null],
    ['blank', 'dark', '#090a0f'],
    ['ruled', 'default', '#f8f8f5'],
    ['blueprint', 'dark', '#1a2a3a'],
  ] as const)('draws the %s %s background behind the content', async (type, theme, fill) => {
    const svg = await exportedSvg(createBoard({ type }, theme));
    expect(svg.querySelector('rect')?.getAttribute('fill') ?? null).toBe(fill);
    expect(svg.lastElementChild?.id).toBe('content');
  });
});
