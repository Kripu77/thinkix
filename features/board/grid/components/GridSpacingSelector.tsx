'use client';

import { cn } from '@thinkix/ui';
import { GRID_DENSITIES, type GridDensity } from '@thinkix/shared';

interface GridSpacingSelectorProps {
  readonly value: GridDensity;
  readonly onChange: (density: GridDensity) => void;
}

export function GridSpacingSelector({
  value,
  onChange,
}: GridSpacingSelectorProps) {
  return (
    <div className="flex gap-0.5 rounded-md bg-muted p-0.5" role="radiogroup" aria-label="Grid spacing">
      {GRID_DENSITIES.map((density) => {
        const isSelected = value === density;
        return (
          <button
            key={density}
            type="button"
            role="radio"
            aria-checked={isSelected}
            aria-label={`${density}px spacing`}
            data-testid={`grid-spacing-${density}`}
            onClick={() => onChange(density)}
            className={cn(
              'h-6 flex-1 rounded-sm text-xs text-muted-foreground tabular-nums outline-none transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring',
              isSelected && 'bg-card text-foreground shadow-float'
            )}
          >
            {density}
          </button>
        );
      })}
    </div>
  );
}
