'use client';

import { useEffect, useMemo, useState } from 'react';
import { useBoard } from '@plait-board/react-board';
import {
  getSelectedElements,
  PlaitElement,
  getRectangleByElements,
  isDragging,
  isMovingElements,
  isSelectionMoving,
  PlaitBoard,
  Path,
  Transforms,
} from '@plait/core';
import { PropertyTransforms, StrokeStyle } from '@plait/common';
import {
  PlaitDrawElement,
  isClosedDrawElement,
  PlaitArrowLine,
  ArrowLineMarkerType,
  ArrowLineShape,
  DrawTransforms,
} from '@plait/draw';
import { MindElement } from '@plait/mind';
import { applyFontFamily, applyFontSize, applyTextColor, applyTextMark, isFrame, toClientPoint } from '@thinkix/plait-utils';
import { isNoColor, cn, Button, HeldContent, HintButton, LogoMark, useIsCompact } from '@thinkix/ui';
import { useFloating, flip, offset, shift, type MiddlewareState } from '@floating-ui/react';
import { Presence } from 'radix-ui/internal';
import { getMemorizeKey } from '@plait/draw';
import {
  ChatCircleIcon,
  TextBIcon,
  TextItalicIcon,
  TextStrikethroughIcon,
  TextTIcon,
  TextUnderlineIcon,
} from '@phosphor-icons/react';
import { useAgentStore } from '@/features/agent/agent-store';
import { isCommentOpen, toSelectionPlace, useCommentMode, useCommentStore } from '@/features/comments';
import { FRAME_NAME_HEIGHT } from '@/features/frames/plugin/frame-name';
import { THEME } from '@/shared/constants';
import { SelectionActions } from '../SelectionActions';
import { ColorDropdown } from './ColorDropdown';
import { ColorSwatches, CurrentColor } from './ColorSwatches';
import { InlinePopover } from './InlinePopover';
import { ArrowDropdown } from './ArrowDropdown';
import { TextColorDropdown } from './TextColorDropdown';
import { FontControl, FontOptions } from './FontControl';
import { FrameActions } from './FrameActions';
import {
  getElementColors,
  hasClosedShape,
  hasStrokeProperty,
  isArrowLineOnly,
  hasTextProperty,
} from './utils';
import posthog from 'posthog-js';

const HIDDEN_RECTANGLE = { x: 0, y: 0, width: 0, height: 0 };

const TEXT_MARKS = [
  { mark: 'bold', label: 'Bold', Icon: TextBIcon },
  { mark: 'italic', label: 'Italic', Icon: TextItalicIcon },
  { mark: 'underlined', label: 'Underline', Icon: TextUnderlineIcon },
  { mark: 'strike', label: 'Strikethrough', Icon: TextStrikethroughIcon },
] as const;

const CLEAR_SPACE = { top: 72, right: 8, bottom: 8, left: 8 };

const getCompactSpace = ({ elements }: MiddlewareState) => ({
  boundary: elements.floating.offsetParent ?? undefined,
  padding: { top: 60, right: 8, bottom: 68, left: 8 },
});

const SEPARATOR = cn(THEME.toolbar.separator, 'compact:hidden');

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
      getBoundingClientRect: () => new DOMRect(left, top - nameHeight, right - left, bottom - top + nameHeight),
    });
  }, [board, board.viewport, showToolbar, x, y, width, height, nameHeight, refs]);

  const handleFillChange = (color: string) => {
    const fillColor = isNoColor(color) ? null : color;

    PropertyTransforms.setFillColor(board, null, {
      getMemorizeKey,
      callback: (element: PlaitElement, path: Path) => {
        if (MindElement.isMindElement(board, element)) {
          Transforms.setNode(board, { fill: fillColor }, path);
        } else if (PlaitDrawElement.isDrawElement(element)) {
          if (isClosedDrawElement(element)) {
            Transforms.setNode(board, { fill: fillColor }, path);
          }
        } else if (hasClosedShape(board, [element])) {
          Transforms.setNode(board, { fill: fillColor }, path);
        }
      },
    });
    posthog.capture('fill_color_changed', { color: fillColor });
  };

  const handleStrokeChange = (color: string) => {
    const strokeColor = isNoColor(color) ? null : color;

    PropertyTransforms.setStrokeColor(board, null, {
      getMemorizeKey,
      callback: (element: PlaitElement, path: Path) => {
        if (MindElement.isMindElement(board, element)) {
          Transforms.setNode(board, { strokeColor }, path);
        } else if (PlaitDrawElement.isDrawElement(element)) {
          if (!PlaitDrawElement.isImage(element)) {
            Transforms.setNode(board, { strokeColor }, path);
          }
        } else if (hasStrokeProperty(board, [element])) {
          Transforms.setNode(board, { strokeColor }, path);
        }
      },
    });
    posthog.capture('stroke_color_changed', { color: strokeColor });
  };

  const handleStrokeWidthChange = (width: number) => {
    PropertyTransforms.setStrokeWidth(board, width, { getMemorizeKey });
    posthog.capture('stroke_width_changed', { width });
  };

  const handleStrokeStyleChange = (style: StrokeStyle) => {
    PropertyTransforms.setStrokeStyle(board, style, { getMemorizeKey });
    posthog.capture('stroke_style_changed', { style });
  };

  const handleFillStyleChange = (fillStyle: string) => {
    const elements = getSelectedElements(board);
    elements.forEach((element) => {
      const path = PlaitBoard.findPath(board, element);
      if (path) {
        Transforms.setNode(board, { fillStyle }, path);
      }
    });
    posthog.capture('fill_style_changed', { fillStyle });
  };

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

  const handleTextChange = (color: string) => {
    const newColor = isNoColor(color) ? null : color;
    applyTextColor(board, newColor);
  };

  const hasFill = hasClosedShape(board, selectedElements);
  const hasStroke = hasStrokeProperty(board, selectedElements);
  const hasText = hasTextProperty(board, selectedElements);

  const marks = colors && TEXT_MARKS.map(({ mark, label, Icon }) => (
    <Button
      key={mark}
      variant="ghost"
      size="icon-sm"
      className={cn('rounded-sm', colors.textMarks[mark] && 'bg-accent')}
      aria-label={label}
      aria-pressed={Boolean(colors.textMarks[mark])}
      title={label}
      onClick={() => applyTextMark(board, mark)}
    >
      <Icon className="size-4.5" />
    </Button>
  ));

  const fontProps = {
    currentFontFamily: colors?.textMarks.fontFamily,
    currentFontSize: colors?.textMarks.fontSize || '16',
    onFamilyChange: (family: string) => applyFontFamily(board, family),
    onSizeChange: (size: string) => applyFontSize(board, size),
  };

  const controls = colors && (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="px-2 max-sm:px-1"
        aria-label="Ask Thinkix about the selection"
        data-testid="ask-about-selection"
        onClick={() => askAbout(selectedElements.map(({ id }) => id))}
      >
        <LogoMark className="size-4.5" />
        <span className="max-sm:hidden">Ask</span>
      </Button>
      <HintButton
        aria-label="Comment on the selection"
        label="Comment"
        onClick={() => startCommenting(toSelectionPlace(board, selectedElements))}
      >
        <ChatCircleIcon className="size-4.5" />
      </HintButton>
      <FrameActions elements={selectedElements} />
      {(hasFill || hasStroke || hasText) && <div className={SEPARATOR} />}

      {hasFill && (
        <ColorDropdown
          type="fill"
          currentColor={colors.fill}
          onColorChange={handleFillChange}
          showFillStyle
          fillStyle={colors.fillStyle}
          onFillStyleChange={handleFillStyleChange}
        />
      )}

      {hasStroke && (
        <>
          {hasFill && <div className={SEPARATOR} />}
          <ColorDropdown
            type="stroke"
            currentColor={colors.stroke}
            onColorChange={handleStrokeChange}
            showStrokeWidth
            strokeWidth={colors.strokeWidth || 2}
            onStrokeWidthChange={handleStrokeWidthChange}
            showStrokeStyle
            strokeStyle={colors.strokeStyle}
            onStrokeStyleChange={handleStrokeStyleChange}
          />
        </>
      )}

      {isArrowLineOnly(selectedElements) && (
        <>
          {(hasFill || hasStroke) && <div className={SEPARATOR} />}
          <ArrowDropdown
            lineShape={colors.arrowLineShape}
            onLineShapeChange={handleArrowLineShapeChange}
            sourceMarker={colors.sourceMarker}
            targetMarker={colors.targetMarker}
            onMarkerChange={handleArrowMarkerChange}
          />
        </>
      )}

      {hasText && (
        <>
          {(hasFill || hasStroke || isArrowLineOnly(selectedElements)) && (
            <div className={SEPARATOR} />
          )}
          {isCompact ? (
            <InlinePopover
              className="w-79"
              label="Text"
              trigger={
                <>
                  <TextTIcon className="size-4.5" />
                  <CurrentColor color={colors.text} />
                </>
              }
            >
              <div className="mb-2 flex justify-between">{marks}</div>
              <FontOptions {...fontProps} />
              <ColorSwatches label="Text color" onChange={handleTextChange} value={colors.text} />
            </InlinePopover>
          ) : (
            <div className="flex items-center gap-0.5">
              {marks}
              <div className={SEPARATOR} />
              <FontControl {...fontProps} />
              <TextColorDropdown currentColor={colors.text} onColorChange={handleTextChange} />
            </div>
          )}
        </>
      )}

      {isCompact && <SelectionActions />}
    </>
  );

  return (
    <Presence.Presence present={showToolbar}>
      <div
        ref={refs.setFloating}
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
