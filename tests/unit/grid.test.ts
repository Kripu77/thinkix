import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlaitBoard } from '@plait/core';
import { renderGridMarkup, type BoardBackground, type GridFrame } from '@thinkix/shared';
import { getGridConfig, setGridConfig, withGrid } from '@/features/board/grid/grid-plugin';

const background = (config: Partial<BoardBackground>): BoardBackground => ({
  type: 'square',
  density: 24,
  showMajor: false,
  ...config,
});
const frame = (x: number, y: number, width = 240, height = 120): GridFrame => ({ x, y, width, height });

function pathCommands(markup: string): string[] {
  return [...markup.matchAll(/ d="([^"]*)"/g)].flatMap(([, d]) => d.match(/M[^M]*/g) ?? []);
}

describe('renderGridMarkup', () => {
  it('draws square lines on world multiples of the spacing', () => {
    expect(pathCommands(renderGridMarkup(background({}), 'default', frame(-10, -10, 50, 50)))).toEqual([
      'M-10 0H40', 'M-10 24H40', 'M0 -10V40', 'M24 -10V40',
    ]);
  });

  it('draws every fifth line as a major line, on both sides of zero', () => {
    const markup = renderGridMarkup(
      background({ type: 'ruled', showMajor: true }), 'default', frame(0, -130, 10, 260),
    );
    const [minor, major] = [...markup.matchAll(/ d="([^"]*)"/g)].map(([, d]) => pathCommands(` d="${d}"`));
    expect(major).toEqual(['M0 -120H10', 'M0 0H10', 'M0 120H10']);
    expect(minor).toHaveLength(8);
  });

  it('keeps isometric lines fixed to the board while the view moves', () => {
    const slope = Math.tan(Math.PI / 6);
    const spacing = 36 / Math.cos(Math.PI / 6);
    for (const [x, y] of [[0, 0], [13, 7], [-501, 333]]) {
      const lines = pathCommands(renderGridMarkup(background({ type: 'isometric' }), 'default', frame(x, y)));
      expect(lines.length).toBeGreaterThan(4);
      for (const line of lines) {
        const [x1, y1, x2] = line.match(/-?[\d.]+/g)!.map(Number);
        const index = (x1 - Math.sign(x2 - x1) * (y1 / slope)) / spacing;
        expect(index).toBeCloseTo(Math.round(index), 2);
      }
    }
  });

  it('draws whole dots, centred on the grid points', () => {
    const markup = renderGridMarkup(background({ type: 'dot' }), 'default', frame(0, 0));
    expect(markup).toContain('x="-12" y="-12" width="24" height="24"');
    expect(markup).toContain('cx="12" cy="12"');
  });

  it('stays small on an enormous board', () => {
    const huge = frame(0, 0, 1e7, 1e7);
    expect(renderGridMarkup(background({ type: 'dot', density: 8 }), 'default', huge).length).toBeLessThan(1000);
    expect(pathCommands(renderGridMarkup(background({ density: 8 }), 'default', huge)).length).toBeLessThan(11_000);
  });

  it.each([
    ['a blank board', background({ type: 'blank' }), 1],
    ['a far zoomed out board', background({}), 0.2],
  ])('draws nothing on %s', (_, config, zoom) => {
    expect(renderGridMarkup(config, 'default', frame(0, 0), zoom)).toBe('');
  });
});

describe('withGrid', () => {
  let board: PlaitBoard;
  let lowerHost: SVGGElement;
  let viewBox: GridFrame;
  let frames: FrameRequestCallback[];
  const flush = () => frames.splice(0).forEach((callback) => callback(0));

  beforeEach(() => {
    const stored = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
    });
    lowerHost = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    viewBox = frame(0, 0, 800, 600);
    frames = [];
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback));
    vi.spyOn(PlaitBoard, 'getElementLowerHost').mockReturnValue(lowerHost);
    vi.spyOn(PlaitBoard, 'getHost').mockReturnValue(
      Object.assign(document.createElement('div'), {
        viewBox: { baseVal: viewBox },
      }) as never,
    );
    board = { viewport: { zoom: 1 }, onChange: vi.fn() } as unknown as PlaitBoard;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('redraws only when the view, not the content, changes', () => {
    withGrid(board);
    setGridConfig(board, { type: 'square' });
    flush();
    const drawn = lowerHost.querySelector('path');
    expect(drawn).not.toBeNull();

    board.onChange();
    board.onChange();
    expect(frames).toHaveLength(1);
    flush();
    expect(lowerHost.querySelector('path')).toBe(drawn);

    viewBox.x = 50;
    board.onChange();
    flush();
    expect(lowerHost.querySelector('path')).not.toBe(drawn);
  });

  it('remembers the choice for the next board', () => {
    withGrid(board);
    setGridConfig(board, { type: 'dot', density: 16 });
    expect(getGridConfig(withGrid({ ...board }))).toEqual({ type: 'dot', density: 16, showMajor: false });
  });

  it.each(['{', 'null', '{"type":"hexagon"}', '{"type":"dot","density":0}'])(
    'ignores the broken saved config %s',
    (stored) => {
      localStorage.setItem('thinkix:grid-background', stored);
      expect(getGridConfig(withGrid(board)).type).toBe('blank');
    },
  );
});
