'use client';

import { ArrowLeftIcon } from '@phosphor-icons/react';
import { Button } from '@thinkix/ui/components/ui/button';
import { BoardLink } from '@/features/usage/BoardLink';

export function BackToBoard() {
  return (
    <Button asChild className="h-11 rounded-xl bg-card shadow-float" size="lg" variant="ghost">
      <BoardLink>
        <ArrowLeftIcon />
        Back to the board
      </BoardLink>
    </Button>
  );
}
