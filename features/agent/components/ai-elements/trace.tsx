'use client';

import { CaretRightIcon, type Icon as PhosphorIcon } from '@phosphor-icons/react';
import { cn, Collapsible, CollapsibleContent, CollapsibleTrigger } from '@thinkix/ui';
import type { ReactNode } from 'react';
import { Shimmer } from './shimmer';

const ROW = 'flex max-w-full items-start gap-2 py-1 text-left text-xs text-muted-foreground';
const INTERACTIVE =
  'group rounded-sm outline-none transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring';

interface TraceProps {
  Icon: PhosphorIcon;
  title: string;
  /** What came of it, shown after the title. */
  detail?: string;
  isRunning?: boolean;
  isError?: boolean;
  /** Shown when the row is opened. */
  children?: ReactNode;
  isOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
  action?: { label: string; Icon: PhosphorIcon; onClick: () => void };
}

/** One line for each thing the assistant does: an icon, what happened, and more on request. */
export function Trace({ Icon, title, detail, isRunning, isError, children, isOpen, onOpenChange, action }: TraceProps) {
  const line = (
    <>
      <Icon aria-hidden className="size-4 shrink-0" />
      {isRunning ? (
        <Shimmer>{title}</Shimmer>
      ) : (
        <span className={cn('min-w-0', detail ? 'truncate' : 'line-clamp-2')} title={detail && title}>
          {title}
        </span>
      )}
      {detail && (
        <span className="max-w-3/5 shrink-0 truncate text-foreground" title={detail}>
          {detail}
        </span>
      )}
    </>
  );
  const rowClass = cn(ROW, isError && 'text-destructive');

  if (action) {
    return (
      <button className={cn(rowClass, INTERACTIVE)} onClick={action.onClick} title={action.label} type="button">
        {line}
        <action.Icon aria-label={action.label} className="my-px size-3.5 shrink-0" />
      </button>
    );
  }
  if (!children) return <div className={rowClass}>{line}</div>;

  return (
    <Collapsible className="w-full" onOpenChange={onOpenChange} open={isOpen}>
      <CollapsibleTrigger className={cn(rowClass, INTERACTIVE)}>
        {line}
        <CaretRightIcon aria-hidden className="my-0.5 size-3 shrink-0 transition-transform duration-150 group-data-[state=open]:rotate-90" />
      </CollapsibleTrigger>
      <CollapsibleContent className="mt-1.5 ml-2 border-l pl-4 text-xs text-muted-foreground">
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
}
