import type { KeyboardEvent } from 'react';
import { useBoard } from '@plait-board/react-board';
import { applyFontFamily, applyFontSize, applyTextColor, applyTextMark } from '@thinkix/plait-utils';
import { BOARD_FONTS, type ElementColors } from '@thinkix/shared';
import { cn, HintButton, isNoColor, Slider, ToggleGroup, ToggleGroupItem } from '@thinkix/ui';
import { findTextMark } from '@/features/board/utils/keyboard';
import { TEXT_MARKS } from '@/shared/constants';
import { ColorSwatches, getSwatchStyle } from './ColorSwatches';
import { InlinePopover } from './InlinePopover';

const JOINED = 'flex gap-0.5 rounded-md bg-muted p-0.5';
const JOINED_ITEM = 'h-7 w-auto flex-1 rounded-sm text-sm font-normal hover:bg-card/60';

export function TextPopover({ colors: { text, textMarks } }: { colors: ElementColors }) {
  const board = useBoard();
  const size = parseInt(textMarks.fontSize ?? '', 10) || 16;

  const changeMark = (event: KeyboardEvent) => {
    const mark = findTextMark(event.nativeEvent);
    if (!mark) return;
    event.preventDefault();
    applyTextMark(board, mark);
  };

  return (
    <InlinePopover
      label="Text"
      onKeyDown={changeMark}
      trigger={
        <span className="flex flex-col items-center gap-0.5 font-medium leading-none">
          Aa
          <span className="h-1 w-4.5 rounded-full bg-current" style={isNoColor(text) ? undefined : getSwatchStyle(text)} />
        </span>
      }
    >
      <div aria-label="Text style" className={cn(JOINED, 'mb-2')} role="group">
        {TEXT_MARKS.map(({ mark, label, icon: Icon, keys }) => (
          <HintButton
            aria-pressed={Boolean(textMarks[mark])}
            className={cn(JOINED_ITEM, 'aria-pressed:bg-card aria-pressed:shadow-float')}
            key={mark}
            label={label}
            onClick={() => applyTextMark(board, mark)}
            shortcut={keys}
            side="top"
          >
            <Icon className="size-4.5" weight="bold" />
          </HintButton>
        ))}
      </div>
      <ToggleGroup
        aria-label="Font"
        className={cn(JOINED, 'mb-3')}
        onValueChange={(family) => applyFontFamily(board, family)}
        value={textMarks.fontFamily}
      >
        {BOARD_FONTS.map(({ label, family }) => (
          <ToggleGroupItem
            className={cn(JOINED_ITEM, 'data-[state=on]:bg-card data-[state=on]:shadow-float')}
            key={family}
            style={{ fontFamily: family }}
            value={family}
          >
            {label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <div className="mb-3 flex items-center gap-3">
        <span className="text-xs text-muted-foreground">Size</span>
        <Slider
          aria-label="Font size"
          className="flex-1"
          max={96}
          min={12}
          onValueChange={([value]) => applyFontSize(board, String(value))}
          step={2}
          value={[size]}
        />
        <span className="w-6 text-right text-xs tabular-nums">{size}</span>
      </div>
      <ColorSwatches
        label="Text colour"
        onChange={(color) => applyTextColor(board, isNoColor(color) ? null : color)}
        value={text}
      />
    </InlinePopover>
  );
}
