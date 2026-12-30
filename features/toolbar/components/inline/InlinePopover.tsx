'use client';

import type { KeyboardEventHandler, ReactNode } from 'react';
import { ATTACHED_ELEMENT_CLASS_NAME } from '@plait/core';
import { cn, Popover, PopoverContent, PopoverTrigger } from '@thinkix/ui';
import { useClearOfPlayer } from '@/features/videos/use-clear-of-player';

interface InlinePopoverProps {
  label: string;
  trigger: ReactNode;
  testId?: string;
  className?: string;
  open?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
  onCloseAutoFocus?: (event: Event) => void;
  onKeyDown?: KeyboardEventHandler;
  children: ReactNode;
}

const focusMenu = (event: Event) => {
  event.preventDefault();
  (event.currentTarget as HTMLElement).focus();
};

export function InlinePopover({ label, trigger, testId, className, onKeyDown, onCloseAutoFocus, children, ...state }: InlinePopoverProps) {
  const clearOfPlayer = useClearOfPlayer();
  return (
    <Popover {...state}>
      <PopoverTrigger
        aria-label={label}
        className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-sm outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-accent pointer-coarse:h-11 pointer-coarse:min-w-11 pointer-coarse:justify-center"
        data-testid={testId}
        title={label}
      >
        {trigger}
      </PopoverTrigger>
      <PopoverContent
        className={cn(ATTACHED_ELEMENT_CLASS_NAME, 'z-[80] w-72 pointer-coarse:w-79', className)}
        onCloseAutoFocus={onCloseAutoFocus}
        onKeyDown={onKeyDown}
        onOpenAutoFocus={focusMenu}
        ref={clearOfPlayer}
        side="top"
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}
