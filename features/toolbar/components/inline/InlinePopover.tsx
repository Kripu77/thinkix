'use client';

import type { ReactNode } from 'react';
import { ATTACHED_ELEMENT_CLASS_NAME } from '@plait/core';
import { cn } from '@thinkix/ui';
import { Popover } from 'radix-ui';

interface InlinePopoverProps {
  label: string;
  trigger: ReactNode;
  testId?: string;
  className?: string;
  children: ReactNode;
}

export function InlinePopover({ label, trigger, testId, className, children }: InlinePopoverProps) {
  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label={label}
        className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-sm outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-accent max-sm:px-1.5"
        data-testid={testId}
        title={label}
      >
        {trigger}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          className={cn(
            ATTACHED_ELEMENT_CLASS_NAME,
            'motion-popup z-[80] rounded-lg bg-popover p-2 text-popover-foreground shadow-menu outline-none',
            className,
          )}
          collisionPadding={8}
          sideOffset={8}
        >
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
