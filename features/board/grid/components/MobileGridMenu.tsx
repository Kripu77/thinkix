'use client';

import { Grid3X3 } from 'lucide-react';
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
          <Grid3X3 className={THEME.toolbar.icon} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" side="bottom">
        <CanvasModePanel {...gridConfig} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
