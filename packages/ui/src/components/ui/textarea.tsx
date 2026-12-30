import type { ComponentProps } from 'react';
import { cn } from '../../lib/utils';

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      className={cn('w-full resize-none bg-transparent text-sm outline-none placeholder:text-muted-foreground pointer-coarse:text-[16px]', className)}
      {...props}
    />
  );
}
