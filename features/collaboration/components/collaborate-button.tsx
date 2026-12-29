'use client';

import { UsersIcon } from '@phosphor-icons/react';
import { Button, cn } from '@thinkix/ui';
import { THEME } from '@/shared/constants';

interface CollaborateButtonProps {
  onClick: () => void;
}

export function CollaborateButton({ onClick }: CollaborateButtonProps) {
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={onClick}
      className={cn(THEME.surface.floating, THEME.toolbar.button, 'h-11 w-auto rounded-xl px-3.5 @max-[1200px]:hidden')}
      data-testid="collaborate-button"
    >
      <UsersIcon />
      <span>Collaborate</span>
    </Button>
  );
}
