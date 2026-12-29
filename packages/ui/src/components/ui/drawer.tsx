'use client';

import type { ComponentProps } from 'react';
import { Drawer as DrawerPrimitive } from '@base-ui/react/drawer';
import { cn } from '../../lib/utils';

export const Drawer = DrawerPrimitive.Root;

export const DrawerClose = DrawerPrimitive.Close;

/** A sheet at the bottom of the screen that stays above the phone's keyboard. Drag it down to close it. */
export function DrawerContent({ className, children, ...props }: DrawerPrimitive.Popup.Props) {
  return (
    <DrawerPrimitive.VirtualKeyboardProvider>
      <DrawerPrimitive.Portal>
        <DrawerPrimitive.Backdrop className="fixed inset-0 z-50 bg-overlay opacity-[calc(1-var(--drawer-swipe-progress))] transition-opacity duration-200 data-swiping:transition-none data-starting-style:opacity-0 data-ending-style:opacity-0" />
        <DrawerPrimitive.Viewport className="fixed inset-0 z-50 flex items-end pt-6 pb-(--drawer-keyboard-inset,0px)">
          <DrawerPrimitive.Popup
            className={cn(
              'relative flex max-h-full w-full transform-[translateY(var(--drawer-swipe-movement-y))] flex-col rounded-t-xl bg-popover pb-[env(safe-area-inset-bottom)] text-popover-foreground shadow-dialog outline-none transition-transform duration-200 data-starting-style:transform-[translateY(100%)] data-ending-style:transform-[translateY(100%)]',
              // Fills the gap that opens below when the sheet is pulled up.
              'after:absolute after:inset-x-0 after:top-[calc(100%-1px)] after:h-12 after:bg-popover',
              className,
            )}
            {...props}
          >
            <div aria-hidden className="mx-auto my-2 h-1 w-9 shrink-0 rounded-full bg-input" />
            <DrawerPrimitive.Content className="flex min-h-0 flex-1 flex-col">{children}</DrawerPrimitive.Content>
          </DrawerPrimitive.Popup>
        </DrawerPrimitive.Viewport>
      </DrawerPrimitive.Portal>
    </DrawerPrimitive.VirtualKeyboardProvider>
  );
}

export function DrawerTitle({ className, ...props }: ComponentProps<typeof DrawerPrimitive.Title>) {
  return <DrawerPrimitive.Title className={cn('text-base font-semibold tracking-tight', className)} {...props} />;
}

export function DrawerDescription({ className, ...props }: ComponentProps<typeof DrawerPrimitive.Description>) {
  return <DrawerPrimitive.Description className={cn('text-sm text-muted-foreground', className)} {...props} />;
}
