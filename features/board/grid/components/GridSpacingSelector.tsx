'use client';

import { ToggleGroup, ToggleGroupItem } from '@thinkix/ui';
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
    <ToggleGroup
      aria-label="Grid spacing"
      className="flex gap-0.5 rounded-md bg-muted p-0.5"
      onValueChange={(density) => onChange(Number(density) as GridDensity)}
      value={String(value)}
    >
      {GRID_DENSITIES.map((density) => (
        <ToggleGroupItem
          key={density}
          aria-label={`${density}px spacing`}
          className="h-6 flex-1 rounded-sm text-xs text-muted-foreground tabular-nums hover:text-foreground data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-float"
          data-testid={`grid-spacing-${density}`}
          value={String(density)}
        >
          {density}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
