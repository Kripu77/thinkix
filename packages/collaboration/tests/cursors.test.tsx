import { act, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlaitBoard } from '@plait/core';
import { CursorOverlay, useSharedCursor } from '@thinkix/collaboration';
import { toBoardPoint } from '@thinkix/plait-utils';
import { placeRemoteCursors, trackRemoteCursors } from '../src/remote-cursors';

const { liveblocks } = vi.hoisted(() => ({
  liveblocks: { others: [] as unknown[], updateMyPresence: vi.fn() },
}));
vi.mock('@liveblocks/react', () => ({
  useOthers: () => liveblocks.others,
  useUpdateMyPresence: () => liveblocks.updateMyPresence,
}));

const peer = (x: number, extra = {}) => ({
  connectionId: 1,
  id: 'anon_1',
  presence: { name: 'Swift Fox', cursor: { x, y: 60 }, ...extra },
});

interface FakeGeometry {
  frame: DOMRect;
  zoom: number;
  viewBox: { x: number; y: number };
  scroll?: { left: number; top: number };
}

const geometry = new Map<PlaitBoard, { container: HTMLElement; host: SVGSVGElement }>();

function createFakeBoard({ frame, zoom, viewBox, scroll = { left: 0, top: 0 } }: FakeGeometry) {
  const container = document.body.appendChild(document.createElement('div'));
  const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  container.getBoundingClientRect = () => frame;
  host.getBoundingClientRect = () => new DOMRect(frame.x - scroll.left, frame.y - scroll.top, 5000, 5000);
  Object.defineProperty(host, 'viewBox', { value: { baseVal: viewBox } });
  const board = { viewport: { zoom }, operations: [], onChange() {} } as unknown as PlaitBoard;
  geometry.set(board, { container, host });
  return { board, container, scroll };
}

describe('cursors', () => {
  let container: HTMLElement;
  let board: PlaitBoard;
  let scroll: { left: number; top: number };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    vi.spyOn(PlaitBoard, 'isAlive').mockReturnValue(true);
    vi.spyOn(PlaitBoard, 'getBoardContainer').mockImplementation((b) => geometry.get(b)!.container as HTMLDivElement);
    vi.spyOn(PlaitBoard, 'getViewportContainer').mockImplementation((b) => geometry.get(b)!.container);
    vi.spyOn(PlaitBoard, 'getHost').mockImplementation((b) => geometry.get(b)!.host);
    ({ board, container, scroll } = createFakeBoard({
      frame: new DOMRect(10, 20, 800, 600),
      zoom: 2,
      viewBox: { x: 100, y: 50 },
    }));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    geometry.clear();
    liveblocks.others = [];
    liveblocks.updateMyPresence.mockClear();
    document.body.innerHTML = '';
  });

  it('sends board coordinates, then null once the pointer leaves the page', () => {
    renderHook(() => useSharedCursor(board));
    container.dispatchEvent(new PointerEvent('pointermove', { clientX: 210, clientY: 120, bubbles: true }));
    vi.advanceTimersByTime(20);
    expect(liveblocks.updateMyPresence).toHaveBeenLastCalledWith({ cursor: { x: 200, y: 100 } });

    container.dispatchEvent(new PointerEvent('pointermove', { clientX: 0, clientY: 0, bubbles: true }));
    document.documentElement.dispatchEvent(new PointerEvent('pointerleave'));
    vi.advanceTimersByTime(20);
    expect(liveblocks.updateMyPresence).toHaveBeenLastCalledWith({ cursor: null });
  });

  it('sends the new board point when the board pans under a still pointer', () => {
    renderHook(() => useSharedCursor(board));
    container.dispatchEvent(new PointerEvent('pointermove', { clientX: 210, clientY: 120, bubbles: true }));
    scroll.left = 40;
    container.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(20);
    expect(liveblocks.updateMyPresence).toHaveBeenLastCalledWith({ cursor: { x: 220, y: 100 } });
  });

  it('hides a cursor that stopped moving, even while others keep updating presence', () => {
    let cursors = trackRemoteCursors(new Map(), [peer(150)], 0);
    cursors = trackRemoteCursors(cursors, [peer(150, { name: 'Renamed' })], 29_000);
    const visibleAt = (now: number) => placeRemoteCursors(board, cursors, now);

    expect(visibleAt(30_000)[0].user.name).toBe('Renamed');
    expect(visibleAt(30_001)).toEqual([]);
    cursors = trackRemoteCursors(cursors, [peer(151)], 31_000);
    expect(visibleAt(31_000)).toHaveLength(1);
  });

  it.each([
    ['a cleared cursor', { cursor: null }],
    ['a peer without a name yet', { name: undefined }],
    ['a peer whose name is not text', { name: { a: 1 } }],
    ['a cursor that is not a point', { cursor: { x: '5', y: null } }],
  ])('ignores %s', (_name, presence) => {
    expect(trackRemoteCursors(new Map(), [peer(5, presence)], 0).size).toBe(0);
  });

  it.each([
    ['a phone', { frame: new DOMRect(0, 0, 390, 700), zoom: 1, viewBox: { x: 200, y: 100 } }],
    ['a zoomed desktop', { frame: new DOMRect(0, 60, 1600, 900), zoom: 0.5, viewBox: { x: -300, y: -40 } }],
    ['a panned board', { frame: new DOMRect(8, 8, 900, 700), zoom: 1, viewBox: { x: 0, y: 0 }, scroll: { left: 150, top: 80 } }],
  ])('shows the peer at the same board point on %s', (_name, receiverGeometry) => {
    const [x, y] = toBoardPoint(board, 410, 320);
    const { board: receiver } = createFakeBoard(receiverGeometry);
    const { frame, zoom, viewBox, scroll: pan = { left: 0, top: 0 } } = { scroll: undefined, ...receiverGeometry };

    const [placed] = placeRemoteCursors(receiver, trackRemoteCursors(new Map(), [peer(0, { cursor: { x, y } })], 0), 0);

    expect([x, y]).toEqual([300, 200]);
    expect(placed).toMatchObject({ x: (300 - viewBox.x) * zoom - pan.left, y: (200 - viewBox.y) * zoom - pan.top });
    expect(toBoardPoint(receiver, placed.x + frame.x, placed.y + frame.y)).toEqual([x, y]);
  });

  it('leaves out cursors outside the visible board', () => {
    expect(placeRemoteCursors(board, trackRemoteCursors(new Map(), [peer(501)], 0), 0)).toEqual([]);
  });

  it('overlay drops an idle cursor on its own', () => {
    render(<CursorOverlay board={board} showsNames cursors={trackRemoteCursors(new Map(), [peer(150)], Date.now())} />);
    expect(screen.queryByText('Swift Fox')).not.toBeNull();

    act(() => void vi.advanceTimersByTime(36_000));
    expect(screen.queryByText('Swift Fox')).toBeNull();
  });
});
