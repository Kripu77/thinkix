'use client';

import { cn, isNoColor, ToggleGroup, ToggleGroupItem } from '@thinkix/ui';
import { CheckIcon } from '@phosphor-icons/react';
import { INLINE_COLORS, NO_COLOR_PATTERN } from '@/shared/constants/inline-toolbar';

interface ColorSwatchesProps {
  label: string;
  value: string;
  onChange: (color: string) => void;
}

const getSwatchStyle = (color: string) => (isNoColor(color) ? NO_COLOR_PATTERN : { backgroundColor: color });

export function CurrentColor({ color }: { color: string }) {
  return <div className="size-4.5 rounded-sm border border-edge" style={getSwatchStyle(color)} />;
}

export function ColorSwatches({ label, value, onChange }: ColorSwatchesProps) {
  return (
    <>
      <div className="mb-2 text-xs text-muted-foreground">{label}</div>
      <ToggleGroup
        aria-label={label}
        className="grid grid-cols-7 gap-1.5 pointer-coarse:gap-2"
        onValueChange={onChange}
        value={isNoColor(value) ? 'transparent' : value}
      >
        {INLINE_COLORS.map((color) => (
          <ToggleGroupItem
            key={color}
            aria-label={isNoColor(color) ? 'No color' : color}
            className={cn(
              'group relative size-6 rounded-sm pointer-coarse:h-9 pointer-coarse:w-full pointer-coarse:min-h-0 pointer-coarse:min-w-0 pointer-coarse:after:absolute pointer-coarse:after:-inset-1 border border-edge transition-transform hover:scale-110',
              'data-[state=on]:ring-2 data-[state=on]:ring-ring',
            )}
            data-color={color}
            data-testid={`color-swatch-${color.replace('#', '')}`}
            style={getSwatchStyle(color)}
            value={color}
          >
            {!isNoColor(color) && (
              <CheckIcon className="hidden size-4 text-white drop-shadow-[0_0_2px_rgba(0,0,0,0.5)] group-data-[state=on]:block" />
            )}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </>
  );
}
