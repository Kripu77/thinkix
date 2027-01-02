import { useReducer } from 'react';
import { useBoard } from '@plait-board/react-board';
import { getEditingTextEditor } from '@plait/common';
import { BoardTransforms, getSelectedElements, type PlaitElement } from '@plait/core';
import { PlaitDrawElement } from '@plait/draw';
import { Presence } from 'radix-ui/internal';
import { ReactEditor } from 'slate-react';
import { getNextArrowShape, rememberLook, type Look } from '@thinkix/board-tools/elements/last-look';
import { ScribbleElement } from '@thinkix/board-tools/elements/scribble';
import type { TextStyle } from '@thinkix/plait-utils';
import { BOARD_FONTS } from '@thinkix/shared';
import { cn, HeldContent, ToggleGroup, ToggleGroupItem, useIsCompact } from '@thinkix/ui';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { isCommentOpen, useCommentStore } from '@/features/comments';
import { useClearOfPlayer } from '@/features/videos/use-clear-of-player';
import { DEFAULT_TOOL, THEME } from '@/shared/constants';
import { PEN_WIDTH_OPTIONS } from '@/shared/constants/inline-toolbar';
import { ArrowPopover, Arrowheads, LineShapes } from './ArrowControls';
import { applyLook, fitLook, getNextElement, getPaint } from './look';
import { NamedColors } from './NamedColors';
import { OptionGroup } from './OptionGroup';
import { StylePopover } from './StylePopover';
import { TextPopover } from './TextPopover';
import { getElementColors, hasClosedShape, hasStrokeProperty, hasText } from './utils';

const SPACE_OVER_TOOLS = { top: 60, bottom: 68 };

const Separator = () => <div className={THEME.toolbar.separator} />;

export function StyleBar() {
  const board = useBoard();
  const { activeTool } = useBoardState().state;
  const isCommenting = useCommentStore((store) => store.isCommenting || isCommentOpen(store));
  const isCompact = useIsCompact();
  const clearOfPlayer = useClearOfPlayer(isCompact ? SPACE_OVER_TOOLS : undefined);
  const [, showNextLook] = useReducer((count: number) => count + 1, 0);

  const nextElement = getNextElement(activeTool);
  const picked = activeTool === DEFAULT_TOOL ? getSelectedElements(board) : [];
  const elements = nextElement
    ? [nextElement]
    : picked.filter((element) => hasStrokeProperty(board, [element]) || hasText(board, element));
  const colors = isCommenting ? null : getElementColors(board, elements);
  const isShown = colors !== null;

  const change = (getLook: (element: PlaitElement) => Look) => {
    for (const element of elements) {
      const look = getLook(element);
      rememberLook(element, look);
      if (!nextElement) applyLook(board, element, look);
    }
    if (activeTool === 'arrow') BoardTransforms.updatePointerType(board, getNextArrowShape());
    showNextLook();
  };
  const changeLook = (look: Look) => change((element) => fitLook(board, element, look));
  const returnToWords = () => {
    const editor = getEditingTextEditor(board) as ReactEditor | undefined;
    if (!editor) return;
    try {
      ReactEditor.focus(editor);
    } catch {
      // Slate throws until React has drawn the restyled words.
      requestAnimationFrame(returnToWords);
    }
  };
  const changeText = (text: TextStyle) => changeLook({ text });

  const controls = colors && (
    <>
      <NamedColors elements={elements} onPick={(name) => change((element) => getPaint(element, name))} />
      {hasStrokeProperty(board, elements) && (
        <StylePopover colors={colors} hasFill={hasClosedShape(board, elements)} onChange={changeLook} />
      )}
      {!isCompact && elements.every(ScribbleElement.isScribble) && (
        <>
          <Separator />
          <OptionGroup
            label="Pen width"
            onChange={(width) => changeLook({ strokeWidth: Number(width) })}
            options={PEN_WIDTH_OPTIONS}
            value={String(colors.strokeWidth)}
          />
        </>
      )}
      {elements.every(PlaitDrawElement.isArrowLine) &&
        (isCompact ? (
          <ArrowPopover colors={colors} onChange={changeLook} />
        ) : (
          <>
            <Separator />
            <LineShapes colors={colors} onChange={changeLook} />
            <Separator />
            <Arrowheads colors={colors} onChange={changeLook} />
          </>
        ))}
      {elements.some((element) => hasText(board, element)) && (
        <>
          {!isCompact && (
            <>
              <Separator />
              <Fonts onPick={(family) => changeText({ 'font-family': family })} value={colors.textMarks.fontFamily} />
            </>
          )}
          <TextPopover colors={colors} isCompact={isCompact} onChange={changeText} />
        </>
      )}
    </>
  );

  return (
    <Presence.Presence present={isShown}>
      <div className="pointer-events-none absolute inset-x-0 top-full mt-3 flex justify-center compact:top-auto compact:bottom-full compact:mt-0 compact:mb-2">
        <div
          aria-label="Style"
          className={cn(
            THEME.toolbar.container,
            'motion-popup pointer-events-auto no-scrollbar max-w-[calc(100cqw-1rem)] shrink-0 origin-top overflow-x-auto compact:origin-bottom',
            '[&_button]:h-9 [&_button]:shrink-0 compact:[&_button]:h-11',
          )}
          data-state={isShown ? 'open' : 'closed'}
          data-testid="style-bar"
          inert={!isShown}
          onMouseDown={(event) => event.preventDefault()}
          onPointerUp={returnToWords}
          ref={clearOfPlayer}
          role="toolbar"
        >
          <HeldContent isHeld={!isShown}>{controls}</HeldContent>
        </div>
      </div>
    </Presence.Presence>
  );
}

function Fonts({ value, onPick }: { value?: string; onPick: (family: string) => void }) {
  return (
    <ToggleGroup aria-label="Font" className="flex gap-0.5" onValueChange={onPick} value={value}>
      {BOARD_FONTS.map(({ label, family }) => (
        <ToggleGroupItem aria-label={label} className="w-9 text-[15px]" key={family} style={{ fontFamily: family }} title={label} value={family}>
          Aa
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
