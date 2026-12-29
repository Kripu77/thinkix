import { act } from '@testing-library/react';
import { getViewportOrigination } from '@plait/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { glideTo } from '@/features/board/utils/camera';
import { renderBoard } from './render-board';

const FAR = { origination: [400, 200] as [number, number], zoom: 2 };
const NEAR = { origination: [-100, -50] as [number, number], zoom: 0.5 };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const wait = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));

it('stops where it is when cancelled, and an old cancel leaves a newer glide alone', async () => {
  const board = await renderBoard();
  const cancelFirst = glideTo(board, FAR);
  await wait(100);
  cancelFirst();
  const stopped = board.viewport.zoom;
  expect(stopped).toBeGreaterThan(1);
  expect(stopped).toBeLessThan(2);
  await wait(1000);
  expect(board.viewport.zoom).toBe(stopped);

  glideTo(board, NEAR);
  cancelFirst();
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

it('jumps at once when the person asked for less motion', async () => {
  const board = await renderBoard();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  await act(async () => void glideTo(board, FAR));
  expect(board.viewport.zoom).toBe(FAR.zoom);
});
