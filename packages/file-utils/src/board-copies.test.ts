import { afterEach, expect, it, vi } from 'vitest';
import type { PlaitBoard } from '@plait/core';
import { strFromU8, unzipSync } from 'fflate';
import { downloadBoards, parseBoardFile } from './index';
import { download } from './filesystem';

vi.mock('./filesystem', () => ({ download: vi.fn() }));

const createBoard = (name: string, id: string) => ({
  name,
  elements: [{ id, type: 'geometry', points: [[0, 0], [10, 10]] }] as unknown as PlaitBoard['children'],
  viewport: { zoom: 1 },
  theme: { themeColorMode: 'dark' } as PlaitBoard['theme'],
});

afterEach(() => vi.mocked(download).mockClear());

it('copies every board into one zip, even when names match', async () => {
  await downloadBoards([createBoard('Plan', 'a'), createBoard('plan!', 'b'), createBoard('Plan', 'c')]);
  const [blob, name] = vi.mocked(download).mock.calls[0];
  expect(name).toBe('thinkix-boards.zip');

  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  const ids = Object.entries(files).map(([file, contents]) => [file, parseBoardFile(strFromU8(contents)).elements[0].id]);
  expect(ids).toEqual([['Plan.thinkix', 'a'], ['plan 2.thinkix', 'b'], ['Plan 3.thinkix', 'c']]);
});

it('saves a single board as a file Thinkix opens', async () => {
  await downloadBoards([createBoard('Plan', 'a')]);
  const [blob, name] = vi.mocked(download).mock.calls[0];
  expect(name).toBe('Plan.thinkix');
  expect(parseBoardFile(await blob.text()).elements[0].id).toBe('a');
});
