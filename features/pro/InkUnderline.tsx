import { cn } from '@thinkix/ui/lib/utils';

export const InkUnderline = ({ className }: { className?: string }) => (
  <svg
    aria-hidden
    className={cn('absolute -inset-x-1 -bottom-2 h-3 w-[calc(100%+8px)] fill-none stroke-spark', className)}
    preserveAspectRatio="none"
    viewBox="0 0 100 14"
  >
    <path
      d="M3 8.5C22 4 58 2.6 96 5.2 70 5.6 44 7.4 24 11.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2.6"
      vectorEffect="non-scaling-stroke"
    />
  </svg>
);
