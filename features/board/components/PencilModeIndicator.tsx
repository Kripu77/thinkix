'use client';

import { PencilSimpleIcon, XIcon } from '@phosphor-icons/react';
import { useBoardState } from '../hooks/use-board-state';
import { Button } from '@thinkix/ui';

export function PencilModeIndicator() {
  const { state, setPencilMode } = useBoardState();
  
  if (!state.isPencilMode) return null;
  
  return (
    <div
      role="status"
      aria-label="Pencil mode is active. Touch input is disabled for palm rejection."
      className="absolute top-18 left-4 @max-[1200px]:top-31 z-50 inline-flex items-center gap-2 rounded-lg bg-card py-1 pr-1 pl-3 text-xs text-card-foreground shadow-float"
    >
      <PencilSimpleIcon className="size-3.5 text-muted-foreground" aria-hidden="true" />
      <span>Pencil mode</span>
      <Button variant="ghost" size="icon-sm" onClick={() => setPencilMode(false)} aria-label="Exit pencil mode">
        <XIcon />
      </Button>
    </div>
  );
}
