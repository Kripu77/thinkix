'use client';

import { cn, Slider, useDropdownOpen } from '@thinkix/ui';
import { TextTIcon } from '@phosphor-icons/react';

const MIN_FONT_SIZE = 12;
const MAX_FONT_SIZE = 96;

interface FontSizeControlProps {
  currentFontSize: string;
  onChange: (size: string) => void;
}

export function FontSizeControl({
  currentFontSize = '16',
  onChange,
}: FontSizeControlProps) {
  const { open, toggle, triggerRef, contentRef } = useDropdownOpen();
  const size = parseInt(currentFontSize, 10) || 16;

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        className={cn(
          'inline-flex items-center gap-1.5 h-8 px-2 max-sm:px-1.5 rounded-md text-sm transition-colors duration-150',
          'hover:bg-accent hover:text-accent-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring'
        )}
        onClick={toggle}
      >
        <TextTIcon className="size-4.5" />
        <span className="text-xs tabular-nums">{size}</span>
      </button>

      {open && (
        <div
          ref={contentRef}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className={cn(
            'absolute top-full left-1/2 -translate-x-1/2 mt-1 z-50 rounded-lg bg-popover text-popover-foreground p-2 shadow-menu',
            'animate-in fade-in-0 zoom-in-95 duration-150'
          )}
        >
          <div className="flex items-center gap-2 w-32">
            <Slider
              value={[size]}
              onValueChange={([value]) => onChange(String(value))}
              min={MIN_FONT_SIZE}
              max={MAX_FONT_SIZE}
              step={2}
              className="flex-1"
            />
          </div>
        </div>
      )}
    </div>
  );
}
