import { cn } from '@thinkix/ui';

export function Shimmer({ children, className }: { children: string; className?: string }) {
  return <span className={cn('shimmer-text', className)}>{children}</span>;
}
