'use client';

import { Toaster as Sonner } from 'sonner';

export { toast } from 'sonner';

const BUTTON =
  'h-7 shrink-0 rounded-md border px-2.5 text-xs font-medium outline-none transition-colors duration-150 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-11';

const TOAST_CLASSES = {
  toast:
    'flex w-88 max-w-full items-center gap-3 rounded-lg bg-popover p-3 text-sm text-popover-foreground shadow-menu',
  content: 'min-w-0 flex-1',
  title: 'font-medium',
  description: 'text-xs wrap-anywhere text-muted-foreground',
  actionButton: BUTTON,
  cancelButton: BUTTON,
};

export function Toaster() {
  return (
    <Sonner
      mobileOffset={{ bottom: 'calc(env(safe-area-inset-bottom) + 5rem)' }}
      position="bottom-center"
      toastOptions={{ unstyled: true, classNames: TOAST_CLASSES }}
    />
  );
}
