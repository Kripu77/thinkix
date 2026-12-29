import { createElement, type ReactNode } from 'react';
import { act, render, renderHook } from '@testing-library/react';
import { BoardContext } from '@plait-board/react-board';
import { Transforms, getSelectedElements, type PlaitBoard, type PlaitElement } from '@plait/core';
import { TooltipProvider } from '@thinkix/ui';
import { beforeEach, expect, it, vi } from 'vitest';
import { BoardDrawing } from '@/features/agent/drawing/board-drawing';
import { executeRun } from '@/features/agent/tools/run-tool';
import { getCamera, getHeldCamera, moveTo, stopGlide } from '@/features/board/utils/camera';
import { BoardProvider } from '@/features/board/hooks/use-board-state';
import { withFrames } from '@/features/frames/plugin/with-frames';
import { Talk } from '@/features/present/Talk';
import { endPresenting, enterTalk, startPresenting, usePresentStore } from '@/features/present/present-store';
import { useTalkView } from '@/features/present/use-talk-view';
import { renderBoard } from './render-board';

const frame: PlaitElement = { id: 'f', type: 'frame', name: 'f', order: 'a0', points: [[3000, 3000], [3300, 3200]] };

const wrapWith = (board: PlaitBoard) =>
  function BoardWrapper({ children }: { children: ReactNode }) {
    return createElement(BoardContext.Provider, { value: { board, listRender: null } }, createElement(BoardProvider, null, children));
  };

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
  renderHook(() => useTalkView('f'), { wrapper: wrapWith(board), reactStrictMode: true });
  expect(getCamera(board)).toEqual(before);
  stopGlide(board);
});

it('keeps nothing selected in a talk when effects run twice', async () => {
  const atOrigin = { ...frame, points: [[0, 0], [300, 200]] };
  const board = await renderBoard([atOrigin], [withFrames]);
  await act(async () => Transforms.setSelection(board, { anchor: [0, 0], focus: [0, 0] }));
  expect(getSelectedElements(board)).toEqual([atOrigin]);

  await act(async () => {
    startPresenting(board);
    const talk = createElement(Talk, { presenting: usePresentStore.getState().presenting! });
    render(createElement(TooltipProvider, null, talk), { wrapper: wrapWith(board), reactStrictMode: true });
    await new Promise((resolve) => setTimeout(resolve));
  });
  expect(getSelectedElements(board)).toEqual([]);
});
