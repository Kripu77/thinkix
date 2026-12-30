'use client';

import type { MouseEvent } from 'react';
import { XIcon } from '@phosphor-icons/react';
import { Button } from '@thinkix/ui';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from '@thinkix/ui/components/ui/drawer';
import type { PreviewDialogProps } from './PreviewDialog';

const keepKeyboardOpen = (event: MouseEvent) => event.preventDefault();

export function PreviewDrawer({
  open,
  onOpenChange,
  title,
  description,
  children,
  preview,
  isPending,
  status,
  action,
}: PreviewDialogProps) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="group h-[calc(100dvh-1.5rem)]">
        <div className="flex items-center gap-1 pr-1 pb-2 pl-5">
          <DrawerTitle className="min-w-0 flex-1 truncate">{title}</DrawerTitle>
          <div onMouseDown={keepKeyboardOpen}>{action}</div>
          <DrawerClose aria-label="Close" render={<Button size="icon" variant="ghost" />}>
            <XIcon />
          </DrawerClose>
        </div>
        <DrawerDescription className="border-b px-5 pb-3 landscape:hidden">{description}</DrawerDescription>
        <div className="flex min-h-0 flex-1 flex-col landscape:flex-row landscape:border-t">
          <div className="flex min-h-0 flex-1 flex-col">{children}</div>
          <div
            aria-busy={isPending}
            className="relative min-h-0 flex-1 overflow-hidden border-t bg-background pointer-coarse:group-has-[textarea:focus]:hidden landscape:border-t-0 landscape:border-l"
          >
            {preview}
          </div>
        </div>
        {status && (
          <p className="border-t px-5 py-3 text-xs text-muted-foreground" role="status">
            {status}
          </p>
        )}
      </DrawerContent>
    </Drawer>
  );
}
