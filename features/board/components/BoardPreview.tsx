'use client';

import { useEffect, useImperativeHandle, type Ref } from 'react';
import { Board, Wrapper, useBoard } from '@plait-board/react-board';
import { BoardTransforms, PlaitBoard, type PlaitElement, type PlaitPlugin, type PlaitTheme } from '@plait/core';
import { withGroup, withText } from '@plait/common';
import { withDraw } from '@plait/draw';
import { withMind } from '@plait/mind';
import { cn } from '@thinkix/ui';
import { ReleaseElements } from './ReleaseElements';
import { addEmojiRenderer } from '@/features/board/plugins/add-emoji-renderer';
import { addImageRenderer } from '@/features/board/plugins/add-image-renderer';
import { addTextRenderer } from '@/features/board/plugins/add-text-renderer';
import { withScribble } from '@/features/board/plugins/scribble';
import { withStickyNote } from '@/features/board/plugins/with-sticky-note';
import { THINKIX_MIND_THEME_COLORS } from '@thinkix/board-tools/elements/mind-theme';
import { withFrameElement } from '@/features/frames/plugin/with-frame-element';
import { ZoomToolbar } from '@/features/toolbar/components/ZoomToolbar';
import '@/app/styles/plait-react-board.css';

export const PREVIEW_PLUGINS: PlaitPlugin[] = [
  withDraw,
  withMind,
  withGroup,
  withText,
  addTextRenderer,
  addImageRenderer,
  addEmojiRenderer,
  withScribble,
  withStickyNote,
  withFrameElement,
];

export const PREVIEW_OPTIONS = {
  readonly: true,
  hideScrollbar: false,
  disabledScrollOnNonFocus: false,
  themeColors: THINKIX_MIND_THEME_COLORS,
};

function FitToFrame({ ref }: { ref?: Ref<PlaitBoard> }) {
  const board = useBoard();
  useImperativeHandle(ref, () => board, [board]);

  useEffect(() => {
    const observer = new ResizeObserver(() => BoardTransforms.fitViewport(board));
    observer.observe(PlaitBoard.getBoardContainer(board));
    return () => observer.disconnect();
  }, [board]);

  return null;
}

interface BoardPreviewProps {
  elements: PlaitElement[];
  theme?: PlaitTheme;
  isInPage?: boolean;
  ref?: Ref<PlaitBoard>;
}

export function BoardPreview({ elements, theme, isInPage, ref }: BoardPreviewProps) {
  return (
    <Wrapper key={theme?.themeColorMode} value={elements} options={PREVIEW_OPTIONS} plugins={PREVIEW_PLUGINS} theme={theme}>
      <ReleaseElements />
      <Board className={cn('h-full w-full [&_.frame-name]:hidden', isInPage && '[&:not(.focused)_.viewport-container]:overflow-hidden!')} />
      <div className="absolute bottom-3 left-3">
        <ZoomToolbar />
      </div>
      <FitToFrame ref={ref} />
    </Wrapper>
  );
}
