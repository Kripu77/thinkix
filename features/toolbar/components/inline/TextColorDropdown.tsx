'use client';

import { cn, useDropdownOpen, isNoColor } from '@thinkix/ui';
import { CheckIcon, PaletteIcon } from '@phosphor-icons/react';
import {
  INLINE_COLORS,
  NO_COLOR_SWATCH,
  NO_COLOR_PATTERN,
} from '@/shared/constants/inline-toolbar';

interface TextColorDropdownProps {
  currentColor: string;
  onColorChange: (color: string) => void;
}

export function TextColorDropdown({
  currentColor,
  onColorChange,
}: TextColorDropdownProps) {
  const { open, toggle, triggerRef, contentRef } = useDropdownOpen();

  const isColorSelected = (color: string) => {
    if (color === NO_COLOR_SWATCH) {
      return isNoColor(currentColor);
    }
    return currentColor === color;
  };

  return (
    <div className="sm:relative">
      <button
        ref={triggerRef}
        type="button"
        className={cn(
          'inline-flex items-center gap-1.5 h-8 px-2 max-sm:px-1.5 rounded-md text-sm transition-colors duration-150',
          'hover:bg-accent hover:text-accent-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring'
        )}
        onClick={toggle}
      >
        <PaletteIcon className="size-4.5" />
        <div
          className="size-4.5 rounded-sm border border-edge"
          style={{
            backgroundColor: isNoColor(currentColor) ? 'transparent' : currentColor,
            ...(isNoColor(currentColor) ? NO_COLOR_PATTERN : {}),
          }}
        />
      </button>

      {open && (
        <div
          ref={contentRef}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className={cn(
            'absolute top-full left-0 mt-1 z-50 w-64 rounded-lg bg-popover text-popover-foreground p-2 shadow-menu',
            'animate-in fade-in-0 zoom-in-95 duration-150'
          )}
        >
          <div className="text-xs text-muted-foreground mb-2">Text color</div>
          <div className="grid grid-cols-6 gap-1.5">
            {INLINE_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                className={cn(
                  'relative size-6 rounded-sm outline-none transition-transform duration-150 hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring',
                  color === NO_COLOR_SWATCH && 'bg-background'
                )}
                style={{
                  backgroundColor: isNoColor(color) ? undefined : color,
                  ...(isNoColor(color) ? NO_COLOR_PATTERN : {}),
                  boxShadow: isColorSelected(color) ? '0 0 0 2px var(--ring)' : undefined,
                  border: isColorSelected(color) ? 'none' : '1px solid var(--edge)',
                }}
                onClick={() => onColorChange(color)}
              >
                {isColorSelected(color) && !isNoColor(color) && (
                  <CheckIcon className="absolute inset-0 h-full w-full p-1 text-white drop-shadow-[0_0_2px_rgba(0,0,0,0.5)]" />
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
