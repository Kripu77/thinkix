import {
  PlaitBoard,
  SELECTION_RECTANGLE_BOUNDING_CLASS_NAME,
  Transforms,
  clearSelectedElement,
  getElementById,
  getSelectedElements,
  type PlaitElement,
} from '@plait/core';
import { getTextManages } from '@plait/common';
import { useOptionalYjsCollaboration, type Presenting } from '@thinkix/collaboration';
import { sortFrames } from '@thinkix/plait-utils';
import { toast } from '@thinkix/ui';
import { create } from 'zustand';
import { getHeldCamera, glideTo, holdCamera, releaseCamera, type Camera } from '@/features/board/utils/camera';
import { useCommentMemory, useCommentStore } from '@/features/comments';
import { surroundOnTheWay } from './surround-store';

const HOME_GLIDE_MS = 640;

interface PresentStore {
  presenting: Presenting | null;
  showsComments: boolean;
}

export const usePresentStore = create<PresentStore>(() => ({ presenting: null, showsComments: false }));

interface Focus {
  element: Element | null;
  selectedIds: string[] | null;
}

let focusBefore: Focus = { element: null, selectedIds: null };

export const useIsPresenting = () => usePresentStore(({ presenting }) => presenting !== null);

export function useIsInTalk(): boolean {
  const isPresenting = useIsPresenting();
  const session = useOptionalYjsCollaboration();
  return isPresenting || typeof session?.following === 'number';
}

export function useShownFrameId(): string | null | undefined {
  const presenting = usePresentStore((store) => store.presenting);
  const { following, presenters } = useOptionalYjsCollaboration() ?? {};
  const followed = typeof following === 'number' ? presenters?.[0]?.presenting : undefined;
  return (presenting ?? followed)?.frameId;
}

export function useShowsComments(): boolean {
  const isInTalk = useIsInTalk();
  const showsComments = usePresentStore((store) => store.showsComments);
  const isHidden = useCommentMemory((memory) => memory.isHidden);
  return isInTalk ? showsComments : !isHidden;
}

export const toggleComments = () => usePresentStore.setState(({ showsComments }) => ({ showsComments: !showsComments }));

export function enterTalk(board: PlaitBoard): Camera {
  const home = holdCamera(board);
  useCommentStore.getState().stopCommenting();
  usePresentStore.setState({ showsComments: false });
  toast.dismiss();
  getSelectedElements(board).flatMap(getTextManages).forEach((text) => text.exitCallback?.());
  clearSelectedElement(board);
  Transforms.setSelection(board, null);
  PlaitBoard.getActiveHost(board).querySelector(`.${SELECTION_RECTANGLE_BOUNDING_CLASS_NAME}`)?.remove();
  return home;
}

export function startPresenting(board: PlaitBoard, frameId?: string): void {
  const frames = sortFrames(board.children);
  const first = frames.find(({ id }) => id === frameId) ?? frames[0];
  if (!first) {
    toast('Draw a frame to present', { description: 'Put it around anything you want to show.' });
    return;
  }
  focusBefore = {
    element: document.activeElement,
    selectedIds: PlaitBoard.isFocus(board) ? getSelectedElements(board).map(({ id }) => id) : null,
  };
  enterTalk(board);
  usePresentStore.setState({ presenting: { frameId: first.id, startedAt: Date.now() } });
}

export function presentFrame(frameId: string | null): void {
  usePresentStore.setState(({ presenting }) => ({ presenting: presenting && { ...presenting, frameId } }));
}

export function endPresenting(board: PlaitBoard): void {
  const home = getHeldCamera(board);
  usePresentStore.setState({ presenting: null });
  if (!home) return;
  glideTo(board, home, HOME_GLIDE_MS, {
    onStep: surroundOnTheWay(null),
    onEnd: () => releaseCamera(board, home),
  });
}

export function restoreFocus(board: PlaitBoard): void {
  const { element, selectedIds } = focusBefore;
  const target = element?.isConnected ? element : document.querySelector('[data-present]');
  if (target instanceof HTMLElement) target.focus({ preventScroll: true });
  if (!selectedIds) return;
  const selected = selectedIds.map((id) => getElementById(board, id)).filter((item): item is PlaitElement => !!item);
  Transforms.addSelectionWithTemporaryElements(board, selected);
}
