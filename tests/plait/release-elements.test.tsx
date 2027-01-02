import { act, render } from '@testing-library/react';
import { TooltipProvider } from '@thinkix/ui';
import { useLayoutEffect } from 'react';
import { expect, it, vi } from 'vitest';
import type { PlaitElement } from '@plait/core';
import { BoardPreview } from '@/features/board/components/BoardPreview';
import { BoardProvider } from '@/features/board/hooks/use-board-state';
import { DrawPicture } from '@/features/pictures/DrawPicture';

vi.mock('@thinkix/storage/pictures', () => ({ savePicture: async () => {} }));
HTMLCanvasElement.prototype.getContext = (() => ({ measureText: (text: string) => ({ width: text.length * 7 }) })) as never;

const topic = (id: string, children: PlaitElement[] = []) => ({ id, data: { topic: { children: [{ text: id }] } }, children });
const mindMap: PlaitElement = { ...topic('root', [topic('branch', [topic('leaf')])]), type: 'mindmap', isRoot: true, points: [[0, 0]] };
const toDraw = { id: 'a', elements: [mindMap], viewport: { zoom: 1 }, updatedAt: 1 };

function WhenClosing({ run }: { run: () => void }) {
  useLayoutEffect(() => run, [run]);
  return null;
}

it.each([
  ['a board picture', <DrawPicture key="picture" onDone={() => {}} toDraw={toDraw} />],
  ['a preview', <BoardPreview elements={[mindMap]} key="preview" />],
])('%s of a mind map can change size while it closes', async (_, board) => {
  const watching = new Set<() => void>();
  vi.stubGlobal('ResizeObserver', class {
    constructor(private onResize: () => void) {}
    observe = () => watching.add(this.onResize);
    unobserve = () => {};
    disconnect = () => watching.delete(this.onResize);
  });
  const resize = vi.fn(() => watching.forEach((onResize) => onResize()));
  const { container, rerender } = await act(async () =>
    render(<>{board}<WhenClosing run={resize} /></>, {
      wrapper: ({ children }) => <TooltipProvider><BoardProvider>{children}</BoardProvider></TooltipProvider>,
    }),
  );
  expect(container.querySelector('[plait-data-id="leaf"]')).not.toBeNull();
  await act(async () => resize());

  await act(async () => rerender(<></>));
  expect(resize).toHaveReturnedTimes(2);
  expect(watching.size).toBe(0);
});
