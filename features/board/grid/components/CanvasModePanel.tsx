'use client';

import type { ReactNode } from 'react';
import { cn, Switch, ToggleGroup } from '@thinkix/ui';
import type { BoardBackground, GridDensity, GridType } from '@thinkix/shared';
import { CanvasModeCard } from './CanvasModeCard';
import { GridSpacingSelector } from './GridSpacingSelector';
import { CANVAS_MODE_ORDER, supportsMajorGrid } from '../constants';

interface CanvasModePanelProps {
  readonly config: BoardBackground;
  readonly onTypeChange: (type: GridType) => void;
  readonly onDensityChange: (density: GridDensity) => void;
  readonly onShowMajorChange: (showMajor: boolean) => void;
}

function Reveal({ isOpen, testId, children }: { isOpen: boolean; testId: string; children: ReactNode }) {
  return (
    <div
      className={cn(
        'grid grid-rows-[1fr] transition-[grid-template-rows,opacity] duration-200 ease-settle',
        !isOpen && 'grid-rows-[0fr] opacity-0',
      )}
      data-testid={testId}
      inert={!isOpen}
    >
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}

export function CanvasModePanel({
  config: { type, density, showMajor },
  onTypeChange,
  onDensityChange,
  onShowMajorChange,
}: CanvasModePanelProps) {
  return (
    <div className="w-64 p-2" data-testid="canvas-mode-panel">
      <h2 className="mb-2 px-1 text-xs text-muted-foreground">Canvas</h2>

      <ToggleGroup
        aria-label="Canvas mode selection"
        className="grid grid-cols-2 gap-1"
        onValueChange={onTypeChange}
        value={type}
      >
        {CANVAS_MODE_ORDER.map((gridType) => (
          <CanvasModeCard
            key={gridType}
            type={gridType}
            isSelected={type === gridType}
          />
        ))}
      </ToggleGroup>

      <Reveal isOpen={type !== 'blank'} testId="grid-settings-container">
        <div className="mt-2 border-t px-1 pt-3 pb-1">
          <h3 className="mb-2 text-xs text-muted-foreground">Grid spacing</h3>
          <GridSpacingSelector value={density} onChange={onDensityChange} />
          <Reveal isOpen={supportsMajorGrid(type)} testId="major-grid-container">
            <label className="flex items-center justify-between p-0.5 pt-3 text-xs text-muted-foreground">
              Major lines
              <Switch checked={showMajor} onCheckedChange={onShowMajorChange} />
            </label>
          </Reveal>
        </div>
      </Reveal>
    </div>
  );
}
