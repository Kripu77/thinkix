'use client';

import { useEffect } from 'react';
import { Board, Wrapper, useBoard } from '@plait-board/react-board';
import { BoardTransforms, PlaitBoard, type PlaitElement, type PlaitPlugin, type PlaitTheme } from '@plait/core';
import { withGroup, withText } from '@plait/common';
import { withDraw } from '@plait/draw';
import { withMind } from '@plait/mind';
import { ReleaseElements } from './ReleaseElements';
import { addImageRenderer } from '@/features/board/plugins/add-image-renderer';
import { addTextRenderer } from '@/features/board/plugins/add-text-renderer';
import { withStickyNote } from '@/features/board/plugins/with-sticky-note';
import { THINKIX_MIND_THEME_COLORS } from '@/features/board/utils';
import '@/app/styles/plait-react-board.css';

const PLUGINS: PlaitPlugin[] = [
  withDraw,
  withMind,
  withGroup,
  withText,
  addTextRenderer,
  addImageRenderer,
  withStickyNote,
];

const OPTIONS = {
  readonly: true,
  hideScrollbar: false,
  disabledScrollOnNonFocus: true,
  themeColors: THINKIX_MIND_THEME_COLORS,
};

function FitToFrame() {
  const board = useBoard();

  useEffect(() => {
    const observer = new ResizeObserver(() => BoardTransforms.fitViewport(board));
    observer.observe(PlaitBoard.getBoardContainer(board));
    return () => observer.disconnect();
  }, [board]);

  return null;
}

export function BoardPreview({ elements, theme }: { elements: PlaitElement[]; theme?: PlaitTheme }) {
  return (
    <Wrapper key={theme?.themeColorMode} value={elements} options={OPTIONS} plugins={PLUGINS} theme={theme}>
      <Board className="h-full w-full" />
      <FitToFrame />
      <ReleaseElements />
    </Wrapper>
  );
}
