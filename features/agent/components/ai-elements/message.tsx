'use client';

import { cn } from '@thinkix/ui';
import { cjk } from '@streamdown/cjk';
import { code } from '@streamdown/code';
import { math } from '@streamdown/math';
import type { UIMessage } from 'ai';
import type { ComponentProps, HTMLAttributes } from 'react';
import { createContext, memo, useContext } from 'react';
import { SOURCE_TAG } from '../../sources';
import { Markdown } from './markdown';

type MessageProps = HTMLAttributes<HTMLDivElement> & {
  from: UIMessage['role'];
};

const MessageRoleContext = createContext<UIMessage['role'] | null>(null);

export const Message = ({ className, from, children, ...props }: MessageProps) => (
  <div
    className={cn(
      'flex w-full max-w-[95%] flex-col gap-2',
      from === 'user' ? 'ml-auto items-end' : 'items-start',
      className,
    )}
    {...props}
  >
    <MessageRoleContext.Provider value={from}>{children}</MessageRoleContext.Provider>
  </div>
);

export const MessageContent = ({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) => {
  const isUser = useContext(MessageRoleContext) === 'user';

  return (
    <div
      className={cn(
        'flex w-fit min-w-0 max-w-full flex-col gap-2 overflow-hidden text-sm',
        'text-foreground',
        isUser && 'ml-auto rounded-lg bg-secondary px-4 py-3',
        className,
      )}
      {...props}
    />
  );
};

const streamdownPlugins = { cjk, code, math } as unknown as ComponentProps<typeof Markdown>['plugins'];

const SOURCE_TAGS = { [SOURCE_TAG]: ['href', 'title'] };

export const MessageResponse = memo(
  ({ className, ...props }: ComponentProps<typeof Markdown>) => (
    <Markdown
      allowedTags={SOURCE_TAGS}
      animated={{ animation: 'blurIn', duration: 200, easing: 'ease-out', sep: 'word' }}
      caret="circle"
      className={cn('size-full [&>*:first-child]:mt-0 [&>*:last-child]:mb-0', className)}
      plugins={streamdownPlugins}
      {...props}
    />
  ),
);

MessageResponse.displayName = 'MessageResponse';
