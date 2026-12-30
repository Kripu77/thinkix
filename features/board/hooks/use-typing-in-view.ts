import { useEffect } from 'react';
import { PlaitBoard } from '@plait/core';
import { getCamera, moveTo } from '../utils/camera';
import { isField } from '../utils/keyboard';

const LOWEST_TEXT = 0.55;

export function useTypingInView(board: PlaitBoard | null): void {
  useEffect(() => {
    const screen = window.visualViewport;
    if (!board || !screen || !matchMedia('(pointer: coarse)').matches) return;

    const liftText = () => {
      const field = document.activeElement;
      if (!isField(field) || !PlaitBoard.getBoardContainer(board).contains(field as Node)) return;
      const lift = (field as Element).getBoundingClientRect().bottom - screen.offsetTop - screen.height * LOWEST_TEXT;
      if (lift <= 0) return;
      const { origination: [x, y], zoom } = getCamera(board);
      moveTo(board, { origination: [x, y + lift / zoom], zoom });
    };
    screen.addEventListener('resize', liftText);
    return () => screen.removeEventListener('resize', liftText);
  }, [board]);
}
