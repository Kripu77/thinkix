import type { ComponentProps } from 'react';
import { HintButton, cn } from '@thinkix/ui';
import { THEME } from '@/shared/constants';

interface ToolbarButtonProps extends ComponentProps<typeof HintButton> {
  isActive?: boolean;
}

export function ToolbarButton({ isActive, className, ...props }: ToolbarButtonProps) {
  return (
    <HintButton
      aria-pressed={isActive}
      className={cn(THEME.toolbar.button, isActive && THEME.toolbar.buttonSelected, className)}
      size="icon"
      {...props}
    />
  );
}
