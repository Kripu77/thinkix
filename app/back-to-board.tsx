'use client';

import { ArrowLeftIcon } from '@phosphor-icons/react';
import { Button } from '@thinkix/ui/components/ui/button';
import { BoardLink } from '@/features/usage/BoardLink';

export function BackToBoard() {
  return (
    <span className="flex h-11 items-center rounded-xl bg-card px-0.5 shadow-float">
      <Button asChild size="lg" variant="ghost">
        <BoardLink>
          <ArrowLeftIcon />
          Back to the board
        </BoardLink>
      </Button>
    </span>
  );
}
