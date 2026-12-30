'use client';

import { UsersIcon } from '@phosphor-icons/react';
import { Button } from '@thinkix/ui';

interface CollaborateButtonProps {
  onClick: () => void;
}

export function CollaborateButton({ onClick }: CollaborateButtonProps) {
  return (
    <Button
      variant="ghost"
      onClick={onClick}
      className="h-9 px-2.5 @max-[1200px]:hidden"
      data-testid="collaborate-button"
    >
      <UsersIcon />
      Share
    </Button>
  );
}
