'use client';

import { cn } from '@thinkix/ui';
import type { BoardBackground, GridDensity, GridType } from '@thinkix/shared';
import { CanvasModeCard } from './CanvasModeCard';
import { GridSpacingSelector } from './GridSpacingSelector';
import { MajorGridSelect } from './MajorGridSelect';
import { CANVAS_MODE_ORDER, supportsMajorGrid } from '../constants';

interface CanvasModePanelProps {
  readonly config: BoardBackground;
  readonly onTypeChange: (type: GridType) => void;
  readonly onDensityChange: (density: GridDensity) => void;
  readonly onShowMajorChange: (showMajor: boolean) => void;
}

export function CanvasModePanel({
  config: { type, density, showMajor },
  onTypeChange,
  onDensityChange,
  onShowMajorChange,
}: CanvasModePanelProps) {
  const isBlankMode = type === 'blank';
  const hasMajorGrid = supportsMajorGrid(type);

  return (
    <div className="w-64 p-2" data-testid="canvas-mode-panel">
      <h2 className="mb-2 px-1 text-xs text-muted-foreground">Canvas</h2>

      <div
        role="radiogroup"
        aria-label="Canvas mode selection"
        className="grid grid-cols-2 gap-1"
      >
        {CANVAS_MODE_ORDER.map((gridType) => (
          <CanvasModeCard
            key={gridType}
            type={gridType}
            isSelected={type === gridType}
            onSelect={onTypeChange}
          />
        ))}
      </div>

      <div
        className={cn(
          'mt-2 px-1 pt-3 border-t border-border transition-opacity duration-150',
          isBlankMode && 'opacity-0 pointer-events-none'
        )}
        aria-hidden={isBlankMode}
        inert={isBlankMode || undefined}
        data-testid="grid-settings-container"
      >
        <div className="mb-3">
          <h3 className="mb-2 text-xs text-muted-foreground">Grid spacing</h3>
          <GridSpacingSelector
            value={density}
            onChange={onDensityChange}
          />
        </div>

        <div
          className={cn(
            'mt-3 transition-opacity duration-150',
            !hasMajorGrid && 'opacity-0 pointer-events-none'
          )}
          aria-hidden={!hasMajorGrid}
          inert={!hasMajorGrid || undefined}
          data-testid="major-grid-container"
        >
          <MajorGridSelect
            checked={showMajor}
            onChange={onShowMajorChange}
          />
        </div>
      </div>
    </div>
  );
}
