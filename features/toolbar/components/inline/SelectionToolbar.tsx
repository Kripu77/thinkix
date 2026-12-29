'use client';

import { memo, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useBoard } from '@plait-board/react-board';
import {
  getSelectedElements,
  PlaitElement,
  getRectangleByElements,
  toHostPointFromViewBoxPoint,
  toScreenPointFromHostPoint,
  isDragging,
  isMovingElements,
  isSelectionMoving,
  PlaitBoard,
  Path,
  type Point,
  Transforms,
} from '@plait/core';
import { PropertyTransforms, StrokeStyle } from '@plait/common';
import { applyTextMark, applyTextColor, applyFontFamily, applyFontSize } from '@thinkix/plait-utils';
import {
  PlaitDrawElement,
  isClosedDrawElement,
  PlaitArrowLine,
  ArrowLineMarkerType,
  ArrowLineShape,
  DrawTransforms,
} from '@plait/draw';
import { MindElement } from '@plait/mind';
import { isNoColor, cn, Button, Hint, LogoMark } from '@thinkix/ui';
import { useFloating, flip, offset, shift } from '@floating-ui/react';
import { Presence } from 'radix-ui/internal';
import { getMemorizeKey } from '@plait/draw';
import {
  ChatCircleIcon,
  TextBIcon,
  TextItalicIcon,
  TextStrikethroughIcon,
  TextUnderlineIcon,
} from '@phosphor-icons/react';
import { useAgentStore } from '@/features/agent/agent-store';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { toSelectionPlace, useCommentStore } from '@/features/comments';
import { THEME } from '@/shared/constants';
import { ColorDropdown } from './ColorDropdown';
import { ArrowDropdown } from './ArrowDropdown';
import { TextColorDropdown } from './TextColorDropdown';
import { FontControl } from './FontControl';
import {
  getElementColors,
  hasClosedShape,
  hasStrokeProperty,
  isArrowLineOnly,
  hasTextProperty,
} from './utils';
import { NO_COLOR_SWATCH } from '@/shared/constants/inline-toolbar';
import posthog from 'posthog-js';

const HIDDEN_RECTANGLE = { x: 0, y: 0, width: 0, height: 0 };

const TEXT_MARKS = [
  { mark: 'bold', label: 'Bold', Icon: TextBIcon },
  { mark: 'italic', label: 'Italic', Icon: TextItalicIcon },
  { mark: 'underlined', label: 'Underline', Icon: TextUnderlineIcon },
  { mark: 'strike', label: 'Strikethrough', Icon: TextStrikethroughIcon },
] as const;

const SEPARATOR = cn(THEME.toolbar.separator, 'max-sm:hidden');

// Nothing is selected while the toolbar leaves, so it keeps what it last showed.
const HeldContent = memo(
  ({ children }: { isHeld: boolean; children: ReactNode }) => children,
  (_, next) => next.isHeld,
);
HeldContent.displayName = 'HeldContent';

export function SelectionToolbar() {
  const board = useBoard();
  const askAbout = useAgentStore((state) => state.askAbout);
  const startComment = useCommentStore((state) => state.startComment);
  const { state, setActiveTool } = useBoardState();
  const [movingOrDragging, setMovingOrDragging] = useState(false);

  const { refs, floatingStyles } = useFloating({
    placement: 'top',
    transform: false,
    middleware: useMemo(() => [offset(8), flip(), shift({ padding: 8 })], []),
  });

  useEffect(() => {
    const { pointerMove, globalPointerUp } = board;

    // eslint-disable-next-line react-hooks/immutability
    board.pointerMove = (event) => {
      if (isMovingElements(board) || isDragging(board)) setMovingOrDragging(true);
      pointerMove(event);
    };

    // The global event also arrives when the pointer is released outside the board.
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
    state.activeTool !== 'comment' &&
    !isSelectionMoving(board) &&
    !movingOrDragging &&
    !PlaitBoard.hasBeenTextEditing(board);
  const colors = showToolbar ? getElementColors(board, selectedElements) : null;
  const { x, y, width, height } = showToolbar
    ? getRectangleByElements(board, selectedElements, false)
    : HIDDEN_RECTANGLE;

  useEffect(() => {
    if (!showToolbar) return;

    const toScreenPoint = (point: Point) =>
      toScreenPointFromHostPoint(board, toHostPointFromViewBoxPoint(board, point));
    const [left, top] = toScreenPoint([x, y]);
    const [right, bottom] = toScreenPoint([x + width, y + height]);

    refs.setPositionReference({
      getBoundingClientRect: () => new DOMRect(left, top, right - left, bottom - top),
    });
  }, [board, board.viewport, showToolbar, x, y, width, height, refs]);

  const handleFillChange = (color: string) => {
    const fillColor = color === NO_COLOR_SWATCH || isNoColor(color) ? null : color;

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
    const strokeColor = color === NO_COLOR_SWATCH || isNoColor(color) ? null : color;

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
      <Hint label="Comment">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Comment on the selection"
          onClick={() => {
            startComment(toSelectionPlace(board, selectedElements));
            setActiveTool('comment');
          }}
        >
          <ChatCircleIcon className="size-4.5" />
        </Button>
      </Hint>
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
          <div className="flex items-center gap-0.5">
            {TEXT_MARKS.map(({ mark, label, Icon }) => (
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
            ))}

            <div className={SEPARATOR} />

            <FontControl
              currentFontFamily={colors.textMarks.fontFamily}
              currentFontSize={colors.textMarks.fontSize || '16'}
              onFamilyChange={(family) => applyFontFamily(board, family)}
              onSizeChange={(size) => applyFontSize(board, size)}
            />

            <TextColorDropdown
              currentColor={colors.text}
              onColorChange={handleTextChange}
            />
          </div>
        </>
      )}
    </>
  );

  return (
    <Presence.Presence present={showToolbar}>
      <div
        ref={refs.setFloating}
        style={floatingStyles}
        data-testid="selection-toolbar"
        data-state={showToolbar ? 'open' : 'closed'}
        className={cn(THEME.toolbar.container, 'motion-popup z-[70] w-max origin-bottom max-sm:gap-0')}
        inert={!showToolbar}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <HeldContent isHeld={!showToolbar}>{controls}</HeldContent>
      </div>
    </Presence.Presence>
  );
}
