'use client';

import { useEffect, useMemo, useState } from 'react';
import { useBoard } from '@plait-board/react-board';
import {
  getSelectedElements,
  getRectangleByElements,
  isDragging,
  isMovingElements,
  isSelectionMoving,
  PlaitBoard,
  RectangleClient,
  Transforms,
} from '@plait/core';
import {
  PlaitDrawElement,
  PlaitArrowLine,
  ArrowLineMarkerType,
  ArrowLineShape,
  DrawTransforms,
} from '@plait/draw';
import { canHoldLink, getVideo, isFrame, toClientPoint } from '@thinkix/plait-utils';
import { cn, Button, HeldContent, HintButton, LogoMark, useIsCompact } from '@thinkix/ui';
import { useFloating, flip, offset, shift, useMergeRefs, type MiddlewareState } from '@floating-ui/react';
import { Presence } from 'radix-ui/internal';
import { ChatCircleIcon, StopIcon } from '@phosphor-icons/react';
import { useAgentStore } from '@/features/agent/agent-store';
import { isCommentOpen, toSelectionPlace, useCommentMode, useCommentStore } from '@/features/comments';
import { FRAME_NAME_HEIGHT } from '@/features/frames/plugin/frame-name';
import { useClearOfPlayer } from '@/features/videos/use-clear-of-player';
import { stopVideo, useVideoStore } from '@/features/videos/video-store';
import { THEME } from '@/shared/constants';
import { SelectionActions } from '../SelectionActions';
import { ArrowDropdown } from './ArrowDropdown';
import { FrameActions } from './FrameActions';
import { LinkPopover } from './LinkPopover';
import { StylePopover } from './StylePopover';
import { TextPopover } from './TextPopover';
import {
  getElementColors,
  hasClosedShape,
  hasStrokeProperty,
  isArrowLineOnly,
  hasTextProperty,
} from './utils';

const HIDDEN_RECTANGLE = { x: 0, y: 0, width: 0, height: 0 };

const CLEAR_SPACE = { top: 72, right: 8, bottom: 8, left: 8 };

const getCompactSpace = ({ elements }: MiddlewareState) => ({
  boundary: elements.floating.offsetParent ?? undefined,
  padding: { top: 60, right: 8, bottom: 68, left: 8 },
});

export function SelectionToolbar() {
  const board = useBoard();
  const askAbout = useAgentStore((state) => state.askAbout);
  const { isCommenting, start: startCommenting } = useCommentMode();
  const hasOpenComment = useCommentStore(isCommentOpen);
  const [movingOrDragging, setMovingOrDragging] = useState(false);

  const isCompact = useIsCompact();
  const { refs, floatingStyles } = useFloating({
    placement: 'top',
    transform: false,
    middleware: useMemo(() => {
      const getSpace = isCompact ? getCompactSpace : () => ({ padding: CLEAR_SPACE });
      return [offset(8), flip(getSpace), shift((state) => ({ ...getSpace(state), crossAxis: true }))];
    }, [isCompact]),
  });

  useEffect(() => {
    const { pointerMove, globalPointerUp } = board;

    // eslint-disable-next-line react-hooks/immutability
    board.pointerMove = (event) => {
      if (isMovingElements(board) || isDragging(board)) setMovingOrDragging(true);
      pointerMove(event);
    };

    board.globalPointerUp = (event) => {
      setMovingOrDragging(false);
      globalPointerUp(event);
    };

    return () => {
      board.pointerMove = pointerMove;
      board.globalPointerUp = globalPointerUp;
    };
  }, [board]);

  const player = useVideoStore((store) => store.player);
  const playingId = useVideoStore((store) => store.playing?.elementId);
  const floatingRef = useMergeRefs([refs.setFloating, useClearOfPlayer()]);

  const selectedElements = getSelectedElements(board);
  const showToolbar =
    selectedElements.length > 0 &&
    !isCommenting &&
    !hasOpenComment &&
    !isSelectionMoving(board) &&
    !movingOrDragging &&
    !PlaitBoard.hasBeenTextEditing(board);
  const colors = showToolbar ? getElementColors(board, selectedElements) : null;
  const { x, y, width, height } = showToolbar
    ? getRectangleByElements(board, selectedElements, false)
    : HIDDEN_RECTANGLE;
  const nameHeight = selectedElements.length === 1 && isFrame(selectedElements[0]) ? FRAME_NAME_HEIGHT : 0;

  useEffect(() => {
    if (!showToolbar) return;

    const [left, top] = toClientPoint(board, x, y);
    const [right, bottom] = toClientPoint(board, x + width, y + height);

    refs.setPositionReference({
      getBoundingClientRect: () => {
        const picked = new DOMRect(left, top - nameHeight, right - left, bottom - top + nameHeight);
        const playing = player?.getBoundingClientRect();
        if (!playing || !RectangleClient.isHit(picked, playing)) return picked;
        const { x, y, width, height } = RectangleClient.getBoundingRectangle([picked, playing]);
        return new DOMRect(x, y, width, height);
      },
    });
  }, [board, board.viewport, showToolbar, x, y, width, height, nameHeight, player, refs]);

  const handleArrowMarkerChange = (end: 'source' | 'target', marker: ArrowLineMarkerType) => {
    const elements = getSelectedElements(board);
    elements.forEach((element) => {
      if (PlaitDrawElement.isArrowLine(element)) {
        const path = PlaitBoard.findPath(board, element);
        if (path) {
          const arrowLine = element as PlaitArrowLine;
          const currentHandle = arrowLine[end] || { marker: ArrowLineMarkerType.none };
          Transforms.setNode(board, {
            [end]: {
              ...currentHandle,
              marker,
            },
          }, path);
        }
      }
    });
  };

  const handleArrowLineShapeChange = (shape: ArrowLineShape) => {
    DrawTransforms.setArrowLineShape(board, { shape });
  };

  const picked = selectedElements.length === 1 ? selectedElements[0] : undefined;
  const hasFill = hasClosedShape(board, selectedElements);
  const hasStyle = hasFill || hasStrokeProperty(board, selectedElements);
  const hasText = hasTextProperty(board, selectedElements);

  const controls = colors && (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="px-2"
        aria-label="Ask Thinkix about the selection"
        data-testid="ask-about-selection"
        onClick={() => askAbout(selectedElements.map(({ id }) => id))}
      >
        <LogoMark className="size-4.5" />
        Ask
      </Button>
      <HintButton
        aria-label="Comment on the selection"
        label="Comment"
        onClick={() => startCommenting(toSelectionPlace(board, selectedElements))}
      >
        <ChatCircleIcon className="size-4.5" />
      </HintButton>
      {picked && (canHoldLink(board, picked) || getVideo(picked)) && <LinkPopover element={picked} key={picked.id} />}
      {picked && picked.id === playingId && (
        <HintButton label="Stop the video" onClick={stopVideo}>
          <StopIcon className="size-4.5" weight="fill" />
        </HintButton>
      )}
      <FrameActions elements={selectedElements} />
      {(hasStyle || hasText) && <div className={cn(THEME.toolbar.separator, 'compact:hidden')} />}
      {hasStyle && <StylePopover colors={colors} hasFill={hasFill} />}
      {isArrowLineOnly(selectedElements) && (
        <ArrowDropdown
          lineShape={colors.arrowLineShape}
          onLineShapeChange={handleArrowLineShapeChange}
          sourceMarker={colors.sourceMarker}
          targetMarker={colors.targetMarker}
          onMarkerChange={handleArrowMarkerChange}
        />
      )}
      {hasText && <TextPopover colors={colors} />}
      {isCompact && <SelectionActions />}
    </>
  );

  return (
    <Presence.Presence present={showToolbar}>
      <div
        ref={floatingRef}
        style={floatingStyles}
        data-testid="selection-toolbar"
        data-state={showToolbar ? 'open' : 'closed'}
        className={cn(THEME.toolbar.container, 'motion-popup pointer-events-auto z-[70] w-max origin-bottom compact:max-w-[calc(100%-1rem)] compact:flex-wrap compact:justify-center compact:gap-0')}
        inert={!showToolbar}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <HeldContent isHeld={!showToolbar}>{controls}</HeldContent>
      </div>
    </Presence.Presence>
  );
}
