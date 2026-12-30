import type { ReactNode } from 'react';
import dynamic from 'next/dynamic';
import type { Point } from '@plait/core';
import { Popover, PopoverContent, PopoverTrigger, cn } from '@thinkix/ui';
import { usesTouch } from '@/features/agent/components/uses-touch';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { CommentAvatar, type CommentAuthor } from './CommentAuthor';

const CommentDrawer = dynamic(() => import('./CommentDrawer').then((module) => module.CommentDrawer));

const PIN =
  'pointer-events-auto absolute top-0 left-0 rounded-full rounded-bl-none bg-popover p-1 shadow-menu outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:after:absolute pointer-coarse:after:-inset-1.5';

const toPinStyle = ([x, y]: Point) => ({
  transform: `translate(calc((${x}px - var(--left)) * var(--zoom)), calc((${y}px - var(--top)) * var(--zoom) - 100%))`,
});

interface CommentPinProps {
  point: Point;
  author: CommentAuthor;
  label: string;
  area: Element | null;
  isOpen: boolean;
  isResolved?: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onEscape: () => void;
  children: ReactNode;
}

export function CommentPin({
  point,
  author,
  label,
  area,
  isOpen,
  isResolved,
  onOpenChange,
  onEscape,
  children,
}: CommentPinProps) {
  const { state } = useBoardState();
  const pin = (
    <button
      aria-label={label}
      className={cn(PIN, isOpen && 'z-10 ring-2 ring-ring', isResolved && 'opacity-60')}
      data-testid="comment-pin"
      onClick={usesTouch() ? () => onOpenChange(true) : undefined}
      style={toPinStyle(point)}
      type="button"
    >
      <CommentAvatar {...author} />
    </button>
  );

  if (usesTouch()) {
    return (
      <>
        {pin}
        <CommentDrawer isOpen={isOpen} label={label} onOpenChange={onOpenChange}>
          {children}
        </CommentDrawer>
      </>
    );
  }

  return (
    <Popover onOpenChange={onOpenChange} open={isOpen}>
      <PopoverTrigger asChild>{pin}</PopoverTrigger>
      <PopoverContent
        aria-label={label}
        className="w-80 max-w-[calc(100vw-1rem)] p-0"
        collisionBoundary={area}
        onEscapeKeyDown={onEscape}
        side={state.isMobile ? 'bottom' : 'right'}
        updatePositionStrategy="always"
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}

interface CommentPinGroupProps {
  point: Point;
  count: number;
  onClick: () => void;
}

export function CommentPinGroup({ point, count, onClick }: CommentPinGroupProps) {
  return (
    <button
      aria-label={`${count} comments`}
      className={cn(PIN, 'grid size-8 place-items-center text-xs font-semibold text-popover-foreground tabular-nums')}
      onClick={onClick}
      style={toPinStyle(point)}
      type="button"
    >
      {count}
    </button>
  );
}
