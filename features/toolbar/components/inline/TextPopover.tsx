import type { KeyboardEvent } from 'react';
import { CaretDownIcon } from '@phosphor-icons/react';
import type { TextMark, TextStyle } from '@thinkix/plait-utils';
import { BOARD_FONTS, type ElementColors } from '@thinkix/shared';
import { cn, HintButton, isNoColor, Slider, ToggleGroup, ToggleGroupItem } from '@thinkix/ui';
import { findTextMark } from '@/features/board/utils/keyboard';
import { TEXT_MARKS } from '@/shared/constants';
import { ColorSwatches, getSwatchStyle } from './ColorSwatches';
import { InlinePopover } from './InlinePopover';

const JOINED = 'flex gap-0.5 rounded-md bg-muted p-0.5';
const JOINED_ITEM = 'h-7 w-auto flex-1 rounded-sm text-sm font-normal hover:bg-card/60';

interface TextPopoverProps {
  colors: ElementColors;
  isCompact: boolean;
  onChange: (style: TextStyle) => void;
}

export function TextPopover({ colors: { text, textMarks }, isCompact, onChange }: TextPopoverProps) {
  const size = parseInt(textMarks.fontSize ?? '', 10) || 16;
  const toggleMark = (mark: TextMark) => onChange({ [mark]: textMarks[mark] ? null : true });

  const changeMark = (event: KeyboardEvent) => {
    const mark = findTextMark(event.nativeEvent);
    if (!mark) return;
    event.preventDefault();
    toggleMark(mark);
  };

  return (
    <InlinePopover
      label="Text style"
      onKeyDown={changeMark}
      trigger={
        isCompact ? (
          <span className="flex flex-col items-center gap-0.5 font-medium leading-none">
            Aa
            <span className="h-1 w-4.5 rounded-full bg-current" style={isNoColor(text) ? undefined : getSwatchStyle(text)} />
          </span>
        ) : (
          <>
            <span className="min-w-4 text-center tabular-nums">{textMarks.fontSize ?? 'Mix'}</span>
            <CaretDownIcon className="size-3 text-muted-foreground" />
          </>
        )
      }
    >
      <div aria-label="Text marks" className={cn(JOINED, 'mb-2')} role="group">
        {TEXT_MARKS.map(({ mark, label, icon: Icon, keys }) => (
          <HintButton
            aria-pressed={Boolean(textMarks[mark])}
            className={cn(JOINED_ITEM, 'aria-pressed:bg-card aria-pressed:shadow-float')}
            key={mark}
            label={label}
            onClick={() => toggleMark(mark)}
            shortcut={keys}
            side="top"
          >
            <Icon className="size-4.5" weight="bold" />
          </HintButton>
        ))}
      </div>
      {isCompact && (
        <ToggleGroup
          aria-label="Font"
          className={cn(JOINED, 'mb-3')}
          onValueChange={(family) => onChange({ 'font-family': family })}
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
      )}
      <div className="mb-3 flex items-center gap-3">
        <span className="text-xs text-muted-foreground">Size</span>
        <Slider
          aria-label="Font size"
          className="flex-1"
          max={96}
          min={12}
          onValueChange={([value]) => onChange({ 'font-size': String(value) })}
          step={2}
          value={[size]}
        />
        <span className="w-6 text-right text-xs tabular-nums">{size}</span>
      </div>
      <ColorSwatches
        label="Text colour"
        onChange={(color) => onChange({ color: isNoColor(color) ? null : color })}
        value={text}
      />
    </InlinePopover>
  );
}
