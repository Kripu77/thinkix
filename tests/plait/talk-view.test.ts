import { createElement, type ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { BoardContext } from '@plait-board/react-board';
import type { PlaitBoard, PlaitElement } from '@plait/core';
import { beforeEach, expect, it, vi } from 'vitest';
import { BoardDrawing } from '@/features/agent/drawing/board-drawing';
import { executeRun } from '@/features/agent/tools/run-tool';
import { getCamera, getHeldCamera, moveTo, stopGlide } from '@/features/board/utils/camera';
import { withFrames } from '@/features/frames/plugin/with-frames';
import { endPresenting, enterTalk, startPresenting } from '@/features/present/present-store';
import { useTalkView } from '@/features/present/use-talk-view';
import { renderBoard } from './render-board';

const frame: PlaitElement = { id: 'f', type: 'frame', name: 'f', order: 'a0', points: [[3000, 3000], [3300, 3200]] };

const runTouch = (board: PlaitBoard) =>
  executeRun('touch shape "Box"', { board, currentBoardId: 'a', currentBoardName: 'A' });

beforeEach(() => {
  vi.stubGlobal('localStorage', { getItem: () => null });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1000, 800));
  // Every glide then ends at once.
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
});

it.each([
  ['a drawing', async (board: PlaitBoard) => new BoardDrawing(board).stop()],
  ['a new shape', async (board: PlaitBoard) => void (await runTouch(board))],
])('%s by the assistant moves the view, but not the view of a talk', async (_, draw) => {
  const board = await renderBoard([frame], [withFrames]);
  const before = getCamera(board);
  await act(() => draw(board));
  expect(getCamera(board)).not.toEqual(before);

  enterTalk(board);
  moveTo(board, { origination: [3000, 3000], zoom: 2 });
  const shown = getCamera(board);
  await act(() => draw(board));
  expect(getCamera(board)).toEqual(shown);
});

it('keeps the view from before a talk when another one starts on the way back', async () => {
  const board = await renderBoard([frame], [withFrames]);
  const before = getCamera(board);
  startPresenting(board);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  await act(async () => {
    board.viewport = { ...board.viewport, zoom: 3 };
    endPresenting(board);
    enterTalk(board);
  });
  stopGlide(board);
  expect(getHeldCamera(board)).toEqual(before);
});

it('glides to the first frame when effects run twice, as they do in development', async () => {
  const board = await renderBoard([frame], [withFrames]);
  const before = getCamera(board);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(BoardContext.Provider, { value: { board, listRender: null } }, children);
  renderHook(() => useTalkView('f'), { wrapper, reactStrictMode: true });
  expect(getCamera(board)).toEqual(before);
  stopGlide(board);
});
