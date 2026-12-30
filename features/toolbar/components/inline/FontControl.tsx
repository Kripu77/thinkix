'use client';

import { Slider, ToggleGroup, ToggleGroupItem } from '@thinkix/ui';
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

export function FontOptions({
  currentFontFamily,
  currentFontSize,
  onFamilyChange,
  onSizeChange,
}: FontControlProps) {
  const size = parseInt(currentFontSize, 10) || 16;

  return (
    <>
      <ToggleGroup
        aria-label="Font"
        className="mb-3 flex flex-col"
        onValueChange={onFamilyChange}
        value={currentFontFamily}
      >
        {BOARD_FONTS.map(({ label, family }) => (
          <ToggleGroupItem
            key={family}
            className="w-full justify-start rounded-sm px-2 text-sm"
            style={{ fontFamily: family }}
            value={family}
          >
            {label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <div className="flex w-36 items-center gap-2 px-2 pb-1 compact:w-full">
        <Slider
          value={[size]}
          onValueChange={([value]) => onSizeChange(String(value))}
          min={MIN_FONT_SIZE}
          max={MAX_FONT_SIZE}
          step={2}
          aria-label="Font size"
          className="flex-1"
        />
        <span className="hidden w-6 text-right text-xs tabular-nums compact:block">{size}</span>
      </div>
    </>
  );
}

export function FontControl(props: FontControlProps) {
  return (
    <InlinePopover
      label="Font"
      trigger={
        <>
          <TextTIcon className="size-4.5" />
          <span className="text-xs tabular-nums">{parseInt(props.currentFontSize, 10) || 16}</span>
        </>
      }
    >
      <FontOptions {...props} />
    </InlinePopover>
  );
}
