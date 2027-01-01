import { act, cleanup } from '@testing-library/react';
import { Transforms, addSelectedElement, clearSelectedElement, type PlaitBoard, type PlaitElement } from '@plait/core';
import { getLink, getText, getVideo, getWords } from '@thinkix/plait-utils';
import { expect, it, vi } from 'vitest';
import { addLinkPaste } from '@/features/board/plugins/add-link-paste';
import { readPreview } from '@/features/links/read-preview';
import { insertVideo } from '@/features/videos/set-video';
import { withVideoSize } from '@/features/videos/with-video-size';
import { renderBoard } from './render-board';

vi.mock('@/features/links/read-preview', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/links/read-preview')>()),
  readPreview: vi.fn(async () => ({ title: 'Big Buck Bunny' })),
}));

HTMLCanvasElement.prototype.getContext = (() => ({ measureText: (text: string) => ({ width: text.length * 7 }) })) as never;

const part = () => ({ update: () => {}, destroy: () => {} });
const withStubs = (board: PlaitBoard) => Object.assign(board, { renderText: part, renderImage: part });
const PLUGINS = [withStubs, addLinkPaste, withVideoSize];

const URL = 'https://youtu.be/YE7VzlLtp-4?t=5';
const VIDEO = { id: 'YE7VzlLtp-4', start: 5, title: 'Big Buck Bunny' };
const mind = (words: string): PlaitElement => ({
  id: 'mind', type: 'mindmap', layout: 'right', isRoot: true, points: [[0, 0]], data: { topic: { children: [{ text: words }] } }, children: [],
});

const paste = (board: PlaitBoard, text = URL) =>
  act(async () => {
    board.insertFragment({ text }, [300, 300]);
    // Plait selects what it inserts a tick later.
    await new Promise((resolve) => setTimeout(resolve));
  });
const pickFirst = (board: PlaitBoard) => {
  clearSelectedElement(board);
  addSelectedElement(board, board.children[0]);
};
const words = (board: PlaitBoard, element: PlaitElement) => getWords(getText(element, board)!);

it.each([['', 'Big Buck Bunny'], ['Mine', 'Mine']])('puts a video on a node that says "%s", and undoes it in one step', async (before, after) => {
  const board = await renderBoard([mind(before)], PLUGINS);
  pickFirst(board);
  await paste(board);
  expect(getVideo(board.children[0])).toEqual(VIDEO);
  expect(words(board, board.children[0])).toBe(after);
  expect(board.children[0].data.image).toMatchObject({ width: 356, height: 200 });

  await act(async () => board.undo());
  expect(getVideo(board.children[0])).toBeUndefined();
  expect(words(board, board.children[0])).toBe(before);
});

it('gives a second video to a new child, and the bare board one of its own', async () => {
  const board = await renderBoard([mind('Mine')], PLUGINS);
  for (const text of [URL, URL]) {
    pickFirst(board);
    await paste(board, text);
  }
  expect(board.children[0].children!.map((child) => [words(board, child), getVideo(child)])).toEqual([['Big Buck Bunny', VIDEO]]);

  clearSelectedElement(board);
  await paste(board);
  expect(board.children[1]).toMatchObject({ type: 'image', points: [[300, 300], [656, 500]], video: VIDEO });
});

it('adds a link instead of a video that only plays on YouTube', async () => {
  vi.mocked(readPreview).mockResolvedValueOnce({ title: 'Big Buck Bunny', problem: 'embedding' });
  const board = await renderBoard([mind('')], PLUGINS);
  pickFirst(board);
  await paste(board);
  expect(getVideo(board.children[0])).toBeUndefined();
  expect(getLink(board.children[0], board)?.url).toBe(URL);
});

it('lets a smaller picture take the place of a video', async () => {
  const board = await renderBoard([mind('Mine')], PLUGINS);
  pickFirst(board);
  await paste(board);
  const image = { url: '/a.png', width: 240, height: 120 };
  await act(async () => Transforms.setNode(board, { data: { ...board.children[0].data, image } }, [0]));
  expect(board.children[0].data.image).toEqual(image);
});

it('never lets a video get smaller than YouTube allows, but other pictures may', async () => {
  const picture = (id: string, video?: object): PlaitElement => ({ id, type: 'image', url: '/a.png', points: [[0, 0], [480, 270]], ...(video && { video }) });
  const board = await renderBoard([picture('v', VIDEO), picture('p')], PLUGINS);
  for (const index of [0, 1]) {
    for (const width of [400, 100]) await act(async () => Transforms.setNode(board, { points: [[0, 0], [width, width / 2]] }, [index]));
  }
  expect(board.children.map(({ points }) => points![1][0])).toEqual([400, 100]);
});

it('leaves a board alone when it closes before Plait selects the new video', async () => {
  const board = await renderBoard([], PLUGINS);
  insertVideo(board, VIDEO, [0, 0]);
  await Promise.resolve();
  const afterChange = vi.spyOn(board, 'afterChange');
  cleanup();
  await new Promise((resolve) => setTimeout(resolve));
  expect(afterChange).not.toHaveBeenCalled();
});
