import { useBoard } from '@plait-board/react-board';
import { applyFontFamily, applyFontSize, applyTextColor, applyTextMark } from '@thinkix/plait-utils';
import { BOARD_FONTS, type ElementColors } from '@thinkix/shared';
import { Button, isNoColor, Slider, ToggleGroup, ToggleGroupItem } from '@thinkix/ui';
import { TEXT_MARKS } from '@/shared/constants';
import { ColorSwatches, getSwatchStyle } from './ColorSwatches';
import { InlinePopover } from './InlinePopover';

export function TextPopover({ colors: { text, textMarks } }: { colors: ElementColors }) {
  const board = useBoard();
  const size = parseInt(textMarks.fontSize ?? '', 10) || 16;

  return (
    <InlinePopover
      label="Text"
      trigger={
        <span className="flex flex-col items-center gap-0.5 font-medium leading-none">
          Aa
          <span className="h-1 w-4.5 rounded-full bg-current" style={isNoColor(text) ? undefined : getSwatchStyle(text)} />
        </span>
      }
    >
      <div className="mb-2 flex gap-1">
        {TEXT_MARKS.map(({ mark, label, icon: Icon }) => (
          <Button
            aria-pressed={Boolean(textMarks[mark])}
            aria-label={label}
            className="aria-pressed:bg-accent"
            key={mark}
            onClick={() => applyTextMark(board, mark)}
            size="icon-sm"
            title={label}
            variant="ghost"
          >
            <Icon className="size-4.5" />
          </Button>
        ))}
      </div>
      <ToggleGroup
        aria-label="Font"
        className="mb-2 flex flex-col"
        onValueChange={(family) => applyFontFamily(board, family)}
        value={textMarks.fontFamily}
      >
        {BOARD_FONTS.map(({ label, family }) => (
          <ToggleGroupItem
            className="w-full justify-start rounded-sm px-2 text-sm"
            key={family}
            style={{ fontFamily: family }}
            value={family}
          >
            {label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <div className="mb-3 flex items-center gap-2 px-2">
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
