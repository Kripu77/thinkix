import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { useBoard } from '@plait-board/react-board';
import { useOptionalYjsCollaboration, type Presenting } from '@thinkix/collaboration';
import type { Frame } from '@thinkix/plait-utils';
import { cn, toast } from '@thinkix/ui';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { useWindowKeys } from '@/features/board/hooks/use-window-keys';
import { isCommentOpen, useCommentStore } from '@/features/comments';
import { isField } from '@/features/board/utils/keyboard';
import { closeLink, useLinkStore } from '@/features/links/link-store';
import { openTapped } from '@/features/links/open-tapped';
import { stopVideo, useVideoStore } from '@/features/videos/video-store';
import { useFrames } from '@/features/frames/use-frames';
import { DEFAULT_TOOL } from '@/shared/constants';
import { TalkBar } from './TalkBar';
import { endPresenting, presentFrame, restoreFocus, toggleComments, usePresentStore } from './present-store';
import { useIsIdle } from './use-is-idle';
import { useTalkTool, useTalkView } from './use-talk-view';

const MAX_TAP_MOVE = 10;
const MIN_SWIPE = 48;

function findReplacement(before: Frame[], after: Frame[], frameId: string): Frame | undefined {
  const at = before.findIndex(({ id }) => id === frameId);
  const nearest = [...before.slice(at + 1), ...before.slice(0, Math.max(at, 0)).reverse()];
  return nearest.find(({ id }) => after.some((frame) => frame.id === id));
}

function useDeletedFrame(frames: Frame[], frameId: string | null): void {
  const framesBefore = useRef(frames);

  useEffect(() => {
    const before = framesBefore.current;
    framesBefore.current = frames;
    if (frameId === null || frames.some(({ id }) => id === frameId)) return;

    const name = before.find(({ id }) => id === frameId)?.name || 'This frame';
    const replacement = findReplacement(before, frames, frameId);
    const next = replacement ? `Now showing ${replacement.name || 'the next frame'}.` : 'Now showing the whole board.';
    toast(`${name} was deleted`, { description: next, position: 'top-center' });
    presentFrame(replacement?.id ?? null);
  }, [frames, frameId]);
}

function useSharedTalk(presenting: Presenting): void {
  const board = useBoard();
  const { presenters = [], setPresenting } = useOptionalYjsCollaboration() ?? {};
  const [newest] = presenters;
  const successor = newest && newest.presenting.startedAt > presenting.startedAt ? newest.name : null;

  useEffect(() => setPresenting?.(presenting), [presenting, setPresenting]);
  useEffect(() => () => setPresenting?.(null), [setPresenting]);

  useEffect(() => {
    if (!successor) return;
    toast(`${successor} is presenting now`, {
      description: 'Your talk ended, because theirs started later.',
      position: 'top-center',
    });
    endPresenting(board);
  }, [board, successor]);
}

export function Talk({ presenting }: { presenting: Presenting }) {
  const board = useBoard();
  const frames = useFrames();
  const { frameId } = presenting;
  const position = frameId === null ? frames.length : frames.findIndex(({ id }) => id === frameId);

  const { state, setActiveTool } = useBoardState();
  const isLaserOn = state.activeTool === 'laser';
  const toggleLaser = () => setActiveTool(isLaserOn ? DEFAULT_TOOL : 'laser');

  const [isListOpen, setIsListOpen] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const isIdle = useIsIdle(barRef);
  const focusBeforeList = useRef<Element | null>(null);
  const press = useRef<{ x: number; y: number } | null>(null);

  useTalkView(frameId);
  useTalkTool(DEFAULT_TOOL);
  useDeletedFrame(frames, frameId);
  useSharedTalk(presenting);

  const showPosition = (next: number) => {
    if (next < 0 || next > frames.length) return;
    setIsListOpen(false);
    useCommentStore.setState({ openedId: null });
    closeLink();
    presentFrame(frames[next]?.id ?? null);
  };
  const step = (by: number) => showPosition(position + by);

  const changeList = (isOpen: boolean) => {
    if (isOpen) focusBeforeList.current = document.activeElement;
    setIsListOpen(isOpen);
  };
  const leaveList = () => {
    if (focusBeforeList.current instanceof HTMLElement) focusBeforeList.current.focus({ preventScroll: true });
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    const { key, target, shiftKey } = event;
    if (event.isComposing || isField(target)) return;

    const hasModifier = event.metaKey || event.ctrlKey || event.altKey;
    const frame = /^[1-9]$/.test(key) ? frames[Number(key) - 1] : undefined;
    if (isListOpen && !frame) return;
    const isOnButton = target instanceof Element && target.closest('button') !== null;
    if (isOnButton && (key === 'Enter' || key === ' ')) return;

    event.stopImmediatePropagation();
    if (hasModifier) {
      if (key === 'a') event.preventDefault();
      return;
    }

    const actions: Record<string, () => void> = {
      ArrowRight: () => step(1),
      ArrowDown: () => step(1),
      PageDown: () => step(1),
      Enter: () => step(1),
      ' ': () => step(shiftKey ? -1 : 1),
      ArrowLeft: () => step(-1),
      ArrowUp: () => step(-1),
      PageUp: () => step(-1),
      Home: () => showPosition(0),
      End: () => showPosition(Math.max(frames.length - 1, 0)),
      g: () => changeList(true),
      k: toggleLaser,
      c: toggleComments,
      Escape: () => {
        if (useLinkStore.getState().openId) closeLink();
        else if (isCommentOpen(useCommentStore.getState())) useCommentStore.setState({ openedId: null });
        else if (useVideoStore.getState().playing) stopVideo();
        else endPresenting(board);
      },
    };
    const action = frame ? () => showPosition(frames.indexOf(frame)) : actions[key.length === 1 ? key.toLowerCase() : key];
    if (!action) return;
    event.preventDefault();
    if (!event.repeat) action();
  };
  useWindowKeys(handleKeyDown, { capture: true });

  useEffect(() => {
    stageRef.current?.focus({ preventScroll: true });
    return () => {
      if (document.fullscreenElement) void document.exitFullscreen();
      if (!usePresentStore.getState().presenting) restoreFocus(board);
    };
  }, [board]);

  const startPress = ({ isPrimary, button, clientX: x, clientY: y }: PointerEvent) => {
    const isClosingCard = isCommentOpen(useCommentStore.getState()) || useLinkStore.getState().openId !== null;
    press.current = isPrimary && button === 0 && !isClosingCard ? { x, y } : null;
  };

  const endPress = ({ currentTarget, pointerType, clientX, clientY }: PointerEvent) => {
    if (!press.current) return;
    const moveX = clientX - press.current.x;
    const moveY = clientY - press.current.y;
    press.current = null;

    const isSwipe = pointerType === 'touch' && !isLaserOn && Math.abs(moveX) > Math.max(MIN_SWIPE, Math.abs(moveY));
    if (isSwipe) {
      step(moveX < 0 ? 1 : -1);
      return;
    }
    if (Math.hypot(moveX, moveY) > MAX_TAP_MOVE) return;
    if (document.elementsFromPoint(clientX, clientY).some((target) => openTapped(board, target))) return;
    const { left, width } = currentTarget.getBoundingClientRect();
    step(clientX - left < width / 3 ? -1 : 1);
  };

  return (
    <section aria-label="Presentation">
      <div
        className={cn('pointer-events-auto absolute inset-0 z-20 touch-none outline-none select-none', (isIdle || isLaserOn) && 'cursor-none')}
        data-testid="talk-stage"
        onContextMenu={(event) => event.preventDefault()}
        onPointerCancel={() => (press.current = null)}
        onPointerDown={startPress}
        onPointerUp={endPress}
        ref={stageRef}
        tabIndex={-1}
      />
      <TalkBar
        frames={frames}
        isIdle={isIdle}
        isLaserOn={isLaserOn}
        isListOpen={isListOpen}
        onEnd={() => endPresenting(board)}
        onListClosed={leaveList}
        onListOpenChange={changeList}
        onShow={showPosition}
        onToggleLaser={toggleLaser}
        position={position}
        ref={barRef}
      />
    </section>
  );
}
