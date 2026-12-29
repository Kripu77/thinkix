import { useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react';
import { useBoard } from '@plait-board/react-board';
import { PlaitBoard } from '@plait/core';
import type { DrawingTool } from '@thinkix/shared';
import { isFrame } from '@thinkix/frames';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { useBoardItems } from '@/features/board/hooks/use-board-items';
import { DEFAULT_TOOL } from '@/shared/constants';
import { refitFrame, showFrame } from './show-frame';

export function useTalkView(frameId: string | null): void {
  const board = useBoard();
  const frame = useBoardItems().filter(isFrame).find(({ id }) => id === frameId);
  const shape = frame?.points.join();
  const isOnBoard = frameId === null || frame !== undefined;
  const shownId = useRef<string | null>(undefined);

  // Strict Mode mounts twice, and the second time has to glide as well.
  useLayoutEffect(
    () => () => {
      shownId.current = undefined;
    },
    [],
  );

  // Before paint, once the side panels have given up their space.
  useLayoutEffect(() => {
    if (!isOnBoard) return;
    if (shownId.current === frameId) {
      refitFrame(board, frameId);
      return;
    }
    shownId.current = frameId;
    showFrame(board, frameId);
  }, [board, frameId, isOnBoard, shape]);

  const refit = useEffectEvent(() => refitFrame(board, frameId));

  useEffect(() => {
    const container = PlaitBoard.getBoardContainer(board);
    const readSize = () => `${container.clientWidth} ${container.clientHeight}`;
    let fitted = readSize();
    const sizes = new ResizeObserver(() => {
      if (readSize() === fitted) return;
      fitted = readSize();
      refit();
    });
    sizes.observe(container);
    return () => sizes.disconnect();
  }, [board]);
}

// Picks a tool for as long as the talk lasts. A drag that ends the talk keeps it until the pointer lifts.
export function useTalkTool(tool: DrawingTool): void {
  const { state, setActiveTool } = useBoardState();
  const pickTool = useEffectEvent(() => {
    // Picking the image tool opens a file dialog.
    const previous = state.activeTool === 'image' ? DEFAULT_TOOL : state.activeTool;
    setActiveTool(tool);
    return () => setActiveTool(previous);
  });

  useEffect(() => {
    let isPressed = false;
    const watch = new AbortController();
    const { signal } = watch;
    window.addEventListener('pointerdown', () => (isPressed = true), { capture: true, signal });
    window.addEventListener('pointerup', () => (isPressed = false), { capture: true, signal });
    const restoreTool = pickTool();
    return () => {
      watch.abort();
      if (isPressed) window.addEventListener('pointerup', restoreTool, { once: true });
      else restoreTool();
    };
  }, []);
}
