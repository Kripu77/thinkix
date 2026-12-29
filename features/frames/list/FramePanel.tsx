import { useMemo, useRef } from 'react';
import { useBoard } from '@plait-board/react-board';
import { PlaitBoard, PlaitHistoryBoard, Transforms } from '@plait/core';
import { PlusIcon, XIcon } from '@phosphor-icons/react';
import { fitCamera, getFrameRect, placeFrame, sortFrames, type Frame } from '@thinkix/frames';
import { Button, Hint, cn } from '@thinkix/ui';
import { SortableList } from '@thinkix/ui/sortable-list';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { glideTo } from '@/features/board/utils';
import { useCommentStore } from '@/features/comments';
import { THEME } from '@/shared/constants';
import { FrameRow } from './FrameRow';
import { FRAME_LIST_BUTTON_ID, setFrameListOpen } from './frame-list-store';
import { useBoardItems } from '@/features/board/hooks/use-board-items';

// The toolbar, and below it the bar and name of the frame that opens.
const TOP_BARS_HEIGHT = 108;
const BOTTOM_BARS_HEIGHT = 72;
const FRAME_PADDING = 32;

function moveFrame(board: PlaitBoard, frameId: string, index: number): void {
  const orders = placeFrame(sortFrames(board.children), frameId, index);
  PlaitHistoryBoard.withNewBatch(board, () => {
    board.children.forEach(({ id }, position) => {
      const order = orders.get(id);
      if (order) Transforms.setNode(board, { order }, [position]);
    });
  });
  // Plait takes undo keys only while it has a selection.
  board.selection ??= { anchor: [0, 0], focus: [0, 0] };
}

/** Selects a frame and moves it into the part of the view that the bars and the list leave free. */
function openFrame(board: PlaitBoard, frame: Frame, panel: HTMLElement): void {
  Transforms.addSelectionWithTemporaryElements(board, [board.children.find(({ id }) => id === frame.id)!]);

  const view = PlaitBoard.getBoardContainer(board).getBoundingClientRect();
  const list = panel.getBoundingClientRect();
  const isStrip = list.width > view.width / 2;
  const left = isStrip ? 0 : list.right - view.left;
  const bottom = isStrip ? view.bottom - list.top : BOTTOM_BARS_HEIGHT;
  const free = { width: view.width - left, height: view.height - TOP_BARS_HEIGHT - bottom };
  const { origination: [x, y], zoom } = fitCamera(getFrameRect(frame), free, FRAME_PADDING);
  glideTo(board, { origination: [x - left / zoom, y - TOP_BARS_HEIGHT / zoom], zoom });
}

function closeList(): void {
  setFrameListOpen(false);
  document.getElementById(FRAME_LIST_BUTTON_ID)?.focus();
}

export default function FramePanel() {
  const board = useBoard();
  const { state, setActiveTool } = useBoardState();
  const isCommenting = useCommentStore((store) => store.isCommenting);
  const items = useBoardItems();
  const frames = useMemo(() => sortFrames(items), [items]);
  const panelRef = useRef<HTMLElement>(null);

  // The board renders on every step of a pan, which the whole sortable list need not do.
  const list = useMemo(
    () => (
      <SortableList
        className="flex min-h-0 flex-col gap-0.5 overflow-auto overscroll-contain px-1.5 pb-1.5 @max-2xl:flex-row"
        items={frames}
        onMove={(id, index) => moveFrame(board, id, index)}
      >
        {(frame, index, handle) => (
          <FrameRow
            frame={frame}
            handle={handle}
            number={index + 1}
            onOpen={() => panelRef.current && openFrame(board, frame, panelRef.current)}
          />
        )}
      </SortableList>
    ),
    [board, frames],
  );

  return (
    <div
      className={cn(
        'pointer-events-none absolute inset-y-18 left-4 z-40 flex w-58 flex-col',
        '@max-2xl:top-auto @max-2xl:right-4 @max-2xl:w-auto',
        // The grid menu has its own bar there, except on small screens.
        !state.isMobile && '@max-2xl:bottom-31',
        state.isPencilMode && '@2xl:pt-12',
        isCommenting && '@max-2xl:hidden',
      )}
    >
      <aside
        aria-label="Frames"
        className={cn(THEME.surface.floating, 'pointer-events-auto flex min-h-0 flex-col')}
        ref={panelRef}
      >
        <div className="flex items-center gap-1 py-1.5 pr-1.5 pl-3.5">
          <h2 className="text-sm font-medium">Frames</h2>
          <span className="mr-auto ml-0.5 text-xs text-muted-foreground tabular-nums">{frames.length}</span>
          <Hint label="Add a frame" shortcut="F">
            <Button aria-label="Add a frame" onClick={() => setActiveTool('frame')} size="icon-sm" variant="ghost">
              <PlusIcon />
            </Button>
          </Hint>
          <Button aria-label="Close frames" onClick={closeList} size="icon-sm" variant="ghost">
            <XIcon />
          </Button>
        </div>
        {frames.length === 0 ? (
          <p className="px-3.5 pb-3.5 text-sm text-muted-foreground">
            Press F and draw a frame around anything you want to show.
          </p>
        ) : (
          list
        )}
      </aside>
    </div>
  );
}
