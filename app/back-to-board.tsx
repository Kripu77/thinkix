'use client';

import { ArrowLeftIcon } from '@phosphor-icons/react';
import { Button } from '@thinkix/ui/components/ui/button';
import { RoomLink } from '@/features/usage/RoomLink';

export function BackToBoard() {
  return (
    <span className="flex h-11 items-center rounded-xl bg-card px-0.5 shadow-float">
      <Button asChild size="lg" variant="ghost">
        <RoomLink>
          <ArrowLeftIcon />
          Back to the board
        </RoomLink>
      </Button>
    </span>
  );
}
