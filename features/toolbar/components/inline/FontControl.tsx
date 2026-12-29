'use client';

import { cn, Slider, useDropdownOpen } from '@thinkix/ui';
import { TextTIcon } from '@phosphor-icons/react';
import { BOARD_FONTS } from '@/shared/constants';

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
  const { open, toggle, triggerRef, contentRef } = useDropdownOpen();
  const size = parseInt(currentFontSize, 10) || 16;

  return (
    <div className="sm:relative">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-label="Font"
        title="Font"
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
            'absolute top-full right-0 mt-1 sm:right-auto sm:left-1/2 sm:-translate-x-1/2 z-50 rounded-lg bg-popover text-popover-foreground p-2 shadow-menu',
            'animate-in fade-in-0 zoom-in-95 duration-150'
          )}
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
        </div>
      )}
    </div>
  );
}
