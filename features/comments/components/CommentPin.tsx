import type { ReactNode } from 'react';
import type { Point } from '@plait/core';
import { Popover, PopoverContent, PopoverTrigger, cn } from '@thinkix/ui';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { CommentAvatar, type CommentAuthor } from './CommentAuthor';

interface CommentPinProps {
  point: Point;
  author: CommentAuthor;
  label: string;
  isOpen: boolean;
  isResolved?: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onEscape: () => void;
  children: ReactNode;
}

export function CommentPin({
  point: [x, y],
  author,
  label,
  isOpen,
  isResolved,
  onOpenChange,
  onEscape,
  children,
}: CommentPinProps) {
  const { state } = useBoardState();
  return (
    <Popover onOpenChange={onOpenChange} open={isOpen}>
      <PopoverTrigger asChild>
        <button
          aria-label={label}
          className={cn(
            'pointer-events-auto absolute top-0 left-0 rounded-full rounded-bl-none bg-popover p-1 shadow-menu outline-none focus-visible:ring-2 focus-visible:ring-ring',
            isOpen && 'z-10 ring-2 ring-ring',
            isResolved && 'opacity-60',
          )}
          data-testid="comment-pin"
          style={{
            transform: `translate(calc((${x}px - var(--left)) * var(--zoom)), calc((${y}px - var(--top)) * var(--zoom) - 100%))`,
          }}
          type="button"
        >
          <CommentAvatar {...author} />
        </button>
      </PopoverTrigger>
      <PopoverContent
        aria-label={label}
        className="w-80 max-w-[calc(100vw-1rem)] p-0"
        onEscapeKeyDown={onEscape}
        side={state.isMobile ? 'bottom' : 'right'}
        updatePositionStrategy="always"
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}
