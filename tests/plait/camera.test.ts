import { act } from '@testing-library/react';
import { BoardTransforms, getViewportOrigination } from '@plait/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { glideTo, stopGlide } from '@/features/board/utils/camera';
import { focusBounds } from '@/features/board/utils/insertion';
import { renderBoard } from './render-board';

const FAR = { origination: [400, 200] as [number, number], zoom: 2 };
const NEAR = { origination: [-100, -50] as [number, number], zoom: 0.5 };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const wait = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));

it('stops where it is, and goes on from there', async () => {
  const board = await renderBoard();
  glideTo(board, FAR);
  await wait(100);
  stopGlide(board);
  const stopped = board.viewport.zoom;
  expect(stopped).toBeGreaterThan(1);
  expect(stopped).toBeLessThan(2);
  await wait(1000);
  expect(board.viewport.zoom).toBe(stopped);

  glideTo(board, NEAR);
  await wait(1000);
  expect(board.viewport.zoom).toBe(NEAR.zoom);
  expect(getViewportOrigination(board)?.[0]).toBeCloseTo(NEAR.origination[0]);
});

it('goes only to the newest place when a second glide starts', async () => {
  const board = await renderBoard();
  glideTo(board, FAR);
  await wait(100);
  glideTo(board, NEAR, 50);
  await wait(1000);
  expect(board.viewport.zoom).toBe(NEAR.zoom);
});

it('gives way when someone zooms on the way', async () => {
  const board = await renderBoard();
  glideTo(board, FAR);
  await wait(100);
  await act(async () => BoardTransforms.updateZoom(board, 0.4));
  await wait(1000);
  expect(board.viewport.zoom).toBe(0.4);
});

it('jumps at once when the person asked for less motion', async () => {
  const board = await renderBoard();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  await act(async () => glideTo(board, FAR));
  expect(board.viewport.zoom).toBe(FAR.zoom);
});

it('leaves the view alone for content without a size', async () => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1000, 800));
  const board = await renderBoard();
  expect(focusBounds(board, { x: 0, y: 0, width: 0, height: 180 })).toBeUndefined();
  expect(focusBounds(board, { x: 0, y: 0, width: 240, height: 180 })).toBeDefined();
});
