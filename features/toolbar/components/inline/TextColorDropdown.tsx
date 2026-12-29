'use client';

import { PaletteIcon } from '@phosphor-icons/react';
import { ColorSwatches, CurrentColor } from './ColorSwatches';
import { InlinePopover } from './InlinePopover';

interface TextColorDropdownProps {
  currentColor: string;
  onColorChange: (color: string) => void;
}

export function TextColorDropdown({ currentColor, onColorChange }: TextColorDropdownProps) {
  return (
    <InlinePopover
      label="Text color"
      className="w-64"
      trigger={
        <>
          <PaletteIcon className="size-4.5" />
          <CurrentColor color={currentColor} />
        </>
      }
    >
      <ColorSwatches label="Text color" onChange={onColorChange} value={currentColor} />
    </InlinePopover>
  );
}
