'use client';

import { Button, cn } from '@thinkix/ui';
import { ArrowDownIcon } from '@phosphor-icons/react';
import { useLayoutEffect, type ComponentProps } from 'react';
import { StickToBottom, useStickToBottomContext } from 'use-stick-to-bottom';

const SETTLE_MS = 100;

export const Conversation = ({ className, ...props }: ComponentProps<typeof StickToBottom>) => (
  <StickToBottom
    className={cn('relative flex-1 overflow-y-hidden', className)}
    initial="instant"
    resize="smooth"
    role="log"
    {...props}
  />
);

export const ConversationContent = ({
  className,
  ...props
}: ComponentProps<typeof StickToBottom.Content>) => (
  <StickToBottom.Content
    className={cn('flex flex-col gap-6 p-4', className)}
    {...props}
  />
);

// StickToBottom takes the scroll of a resized pane for the reader's own.
export function KeepAtBottom({ paneHeight }: { paneHeight?: string }) {
  const { scrollToBottom, state } = useStickToBottomContext();

  useLayoutEffect(() => {
    if (state.isAtBottom) void scrollToBottom({ animation: 'instant', ignoreEscapes: true, duration: SETTLE_MS });
  }, [paneHeight, scrollToBottom, state]);

  return null;
}

export const ConversationScrollButton = ({
  className,
  ...props
}: ComponentProps<typeof Button>) => {
  const { isAtBottom, scrollToBottom } = useStickToBottomContext();

  if (isAtBottom) {
    return null;
  }

  return (
    <Button
      className={cn(
        'absolute bottom-4 left-[50%] -translate-x-1/2 rounded-full border-none bg-card shadow-float',
        className,
      )}
      aria-label="Scroll to latest message"
      onClick={() => scrollToBottom()}
      size="icon"
      type="button"
      variant="outline"
      {...props}
    >
      <ArrowDownIcon className="size-4" />
    </Button>
  );
};
