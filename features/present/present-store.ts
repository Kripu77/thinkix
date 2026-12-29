import {
  PlaitBoard,
  Transforms,
  clearSelectedElement,
  getElementById,
  getSelectedElements,
  type PlaitElement,
} from '@plait/core';
import { useOptionalYjsCollaboration, type Presenting } from '@thinkix/collaboration';
import { sortFrames } from '@thinkix/frames';
import { toast } from '@thinkix/ui';
import { create } from 'zustand';
import { getCamera, glideTo } from '@/features/board/utils/camera';
import { useCommentMemory, useCommentStore } from '@/features/comments';
import { getHeldViewport, holdViewport } from '@/features/storage';
import { surroundOnTheWay } from './surround-store';

const HOME_GLIDE_MS = 640;

interface PresentStore {
  /** What this tab presents, or null. */
  presenting: Presenting | null;
  showsComments: boolean;
}

export const usePresentStore = create<PresentStore>(() => ({ presenting: null, showsComments: false }));

/** What the keyboard was on before the talk: something on the page, and what was selected if that was the board. */
interface Focus {
  element: Element | null;
  selectedIds: string[] | null;
}

let focusBefore: Focus = { element: null, selectedIds: null };

export const useIsPresenting = () => usePresentStore(({ presenting }) => presenting !== null);

/** This tab shows a talk: its own, or one it follows. */
export function useIsInTalk(): boolean {
  const isPresenting = useIsPresenting();
  const session = useOptionalYjsCollaboration();
  return isPresenting || typeof session?.following === 'number';
}

/** A talk starts without comments, and showing them there leaves the person's own choice alone. */
export function useShowsComments(): boolean {
  const isInTalk = useIsInTalk();
  const showsComments = usePresentStore((store) => store.showsComments);
  const isHidden = useCommentMemory((memory) => memory.isHidden);
  return isInTalk ? showsComments : !isHidden;
}

export const toggleComments = () => usePresentStore.setState(({ showsComments }) => ({ showsComments: !showsComments }));

/** From here on, the view that is saved with the board is the one from before the talk. */
export function enterTalk(board: PlaitBoard): void {
  holdViewport(board, getHeldViewport(board) ?? getCamera(board));
  useCommentStore.getState().stopCommenting();
  usePresentStore.setState({ showsComments: false });
  // One left from before would cover the bar.
  toast.dismiss();
  // Plait takes keys, copy and paste only while the board has a selection.
  clearSelectedElement(board);
  Transforms.setSelection(board, null);
}

/** Starts at `frameId`, or at the first frame. */
export function startPresenting(board: PlaitBoard, frameId?: string): void {
  const frames = sortFrames(board.children);
  const first = frames.find(({ id }) => id === frameId) ?? frames[0];
  if (!first) {
    toast('Draw a frame to present', { description: 'Press F and draw one around anything you want to show.' });
    return;
  }
  focusBefore = {
    element: document.activeElement,
    selectedIds: PlaitBoard.isFocus(board) ? getSelectedElements(board).map(({ id }) => id) : null,
  };
  enterTalk(board);
  usePresentStore.setState({ presenting: { frameId: first.id, startedAt: Date.now() } });
}

/** Null shows the whole board. */
export function presentFrame(frameId: string | null): void {
  usePresentStore.setState(({ presenting }) => ({ presenting: presenting && { ...presenting, frameId } }));
}

export function endPresenting(board: PlaitBoard): void {
  const home = getHeldViewport(board);
  usePresentStore.setState({ presenting: null });
  if (!home?.origination) return;
  glideTo(board, { origination: home.origination, zoom: home.zoom }, HOME_GLIDE_MS, {
    onStep: surroundOnTheWay(null),
    onEnd: () => {
      const isPresentingAgain = usePresentStore.getState().presenting !== null;
      if (!isPresentingAgain) holdViewport(board, null);
    },
  });
}

/** Call once the bars are back. What had the focus may have left with them, and then Present takes it. */
export function restoreFocus(board: PlaitBoard): void {
  const { element, selectedIds } = focusBefore;
  const target = element?.isConnected ? element : document.querySelector('[data-present]');
  if (target instanceof HTMLElement) target.focus({ preventScroll: true });
  if (!selectedIds) return;
  const selected = selectedIds.map((id) => getElementById(board, id)).filter((item): item is PlaitElement => !!item);
  Transforms.addSelectionWithTemporaryElements(board, selected);
}
