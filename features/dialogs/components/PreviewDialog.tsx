'use client';

import type { ReactNode } from 'react';
import { Button, cn, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@thinkix/ui';

interface PreviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus?: (event: Event) => void;
  title: string;
  description: ReactNode;
  children: ReactNode;
  preview: ReactNode;
  isPending: boolean;
  status: ReactNode;
  options?: ReactNode;
  action: ReactNode;
  columns?: string;
}

export function PreviewDialog({
  open,
  onOpenChange,
  onCloseAutoFocus,
  title,
  description,
  children,
  preview,
  isPending,
  status,
  options,
  action,
  columns = 'md:grid-cols-[2fr_3fr]',
}: PreviewDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        // It only fades in, because Plait measures the preview as drawn and would fit it to the smaller size.
        className="flex h-[min(720px,90dvh)] max-w-5xl flex-col gap-0 overflow-hidden p-0 zoom-in-100"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader className="border-b px-5 py-4 pr-12">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className={cn('grid min-h-0 flex-1 grid-rows-2 md:grid-rows-1', columns)}>
          <div className="flex min-h-0 flex-col border-b md:border-r md:border-b-0">{children}</div>
          <div className="relative min-h-0 overflow-hidden bg-background" aria-busy={isPending}>
            {preview}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t px-5 py-3">
          <p className="min-w-0 truncate text-xs text-muted-foreground" role="status">
            {status}
          </p>
          <div className="flex shrink-0 gap-2">
            {options}
            <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            {action}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
