'use client';

import { cn, Slider } from '@thinkix/ui';
import { TextTIcon } from '@phosphor-icons/react';
import { BOARD_FONTS } from '@/shared/constants';
import { InlinePopover } from './InlinePopover';

const MIN_FONT_SIZE = 12;
const MAX_FONT_SIZE = 96;

interface FontControlProps {
  currentFontFamily?: string;
  currentFontSize: string;
  onFamilyChange: (family: string) => void;
  onSizeChange: (size: string) => void;
}

export function FontControl({
  currentFontFamily,
  currentFontSize,
  onFamilyChange,
  onSizeChange,
}: FontControlProps) {
  const size = parseInt(currentFontSize, 10) || 16;

  return (
    <InlinePopover
      label="Font"
      trigger={
        <>
          <TextTIcon className="size-4.5" />
          <span className="text-xs tabular-nums">{size}</span>
        </>
      }
    >
      <div className="mb-3 flex flex-col">
        {BOARD_FONTS.map(({ label, family }) => (
          <button
            key={family}
            type="button"
            aria-pressed={family === currentFontFamily}
            className={cn(
              'h-8 rounded-sm px-2 text-left text-sm outline-none transition-colors duration-150 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring',
              family === currentFontFamily && 'bg-accent',
            )}
            onClick={() => onFamilyChange(family)}
            style={{ fontFamily: family }}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="flex w-36 items-center gap-2 px-2 pb-1">
        <Slider
          value={[size]}
          onValueChange={([value]) => onSizeChange(String(value))}
          min={MIN_FONT_SIZE}
          max={MAX_FONT_SIZE}
          step={2}
          aria-label="Font size"
          className="flex-1"
        />
      </div>
    </InlinePopover>
  );
}
