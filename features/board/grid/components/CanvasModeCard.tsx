'use client';

import { CheckIcon } from '@phosphor-icons/react';
import { ToggleGroupItem } from '@thinkix/ui';
import type { GridType } from '@thinkix/shared';
import { CANVAS_MODE_LABELS } from '../constants';
import { GRID_TYPE_PREVIEWS } from './grid-type-previews';

interface CanvasModeCardProps {
  readonly type: GridType;
  readonly isSelected: boolean;
}

export function CanvasModeCard({ type, isSelected }: CanvasModeCardProps) {
  const label = CANVAS_MODE_LABELS[type];

  return (
    <ToggleGroupItem
      aria-label={label}
      className="h-auto w-full justify-start gap-2 px-2 py-1.5 text-xs text-muted-foreground"
      data-testid={`canvas-mode-${type}`}
      value={type}
    >
      <div className="size-6 shrink-0" data-testid="canvas-mode-preview">
        {GRID_TYPE_PREVIEWS[type]}
      </div>
      <span>{label}</span>
      {isSelected && <CheckIcon className="ml-auto size-3.5" aria-hidden="true" />}
    </ToggleGroupItem>
  );
}
