'use client';

import { GridNineIcon } from '@phosphor-icons/react';
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@thinkix/ui';
import { THEME } from '@/shared/constants';
import { useGridConfig } from '../hooks/use-grid-config';
import { CanvasModePanel } from './CanvasModePanel';

export function MobileGridMenu() {
  const gridConfig = useGridConfig();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={THEME.toolbar.button}
          aria-label="Canvas mode"
          data-testid="canvas-mode-trigger-mobile"
        >
          <GridNineIcon className={THEME.toolbar.icon} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-66" side="bottom">
        <CanvasModePanel {...gridConfig} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
