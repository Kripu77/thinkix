'use client';

import { CheckIcon } from '@phosphor-icons/react';
import { cn } from '@thinkix/ui';
import type { GridType } from '@thinkix/shared';
import { CANVAS_MODE_LABELS } from '../constants';
import { GRID_TYPE_PREVIEWS } from './grid-type-previews';

interface CanvasModeCardProps {
  readonly type: GridType;
  readonly isSelected: boolean;
  readonly onSelect: (type: GridType) => void;
}

export function CanvasModeCard({
  type,
  isSelected,
  onSelect,
}: CanvasModeCardProps) {
  const label = CANVAS_MODE_LABELS[type];

  return (
    <button
      type="button"
      role="radio"
      aria-checked={isSelected}
      aria-label={label}
      data-testid={`canvas-mode-${type}`}
      onClick={() => onSelect(type)}
      className={cn(
        'flex items-center gap-2 rounded-md px-2 py-1.5 text-xs text-muted-foreground outline-none transition-colors duration-150 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring',
        isSelected && 'bg-accent text-foreground'
      )}
    >
      <div className="size-6 shrink-0" data-testid="canvas-mode-preview">
        {GRID_TYPE_PREVIEWS[type]}
      </div>
      <span>{label}</span>
      {isSelected && <CheckIcon className="ml-auto size-3.5" aria-hidden="true" />}
    </button>
  );
}
