'use client';

import { Toaster as Sonner } from 'sonner';
import { cn } from '../../lib/utils';
import { buttonVariants } from './button';

export { toast } from 'sonner';

const BUTTON = 'shrink-0 text-xs pointer-coarse:h-11 [&_svg]:size-3.5';

const TOAST_CLASSES = {
  toast:
    'flex w-88 max-w-full items-center gap-3 rounded-lg bg-popover p-3 text-sm text-popover-foreground shadow-menu',
  content: 'min-w-0 flex-1',
  title: 'font-medium',
  description: 'text-xs wrap-anywhere text-muted-foreground',
  actionButton: cn(buttonVariants({ variant: 'outline', size: 'sm' }), BUTTON),
  cancelButton: cn(buttonVariants({ variant: 'ghost', size: 'sm' }), BUTTON),
};

export function Toaster({ isRaised }: { isRaised?: boolean }) {
  return (
    <Sonner
      className={cn('transition-transform duration-200', isRaised && '-translate-y-14')}
      mobileOffset={{ bottom: 'calc(env(safe-area-inset-bottom) + 5rem)' }}
      position="bottom-center"
      toastOptions={{ unstyled: true, classNames: TOAST_CLASSES }}
    />
  );
}
