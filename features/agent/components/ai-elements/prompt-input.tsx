'use client';

import {
  Button,
  cn,
  Textarea,
} from '@thinkix/ui';
import type { ChatStatus, FileUIPart } from 'ai';
import { ArrowUpIcon, StopIcon } from '@phosphor-icons/react';
import type {
  FormEvent,
  HTMLAttributes,
  ComponentProps,
} from 'react';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';

interface PromptInputMessage {
  text: string;
  files: FileUIPart[];
}

interface PromptInputContextValue {
  text: string;
  canSend: boolean;
  setText: (value: string) => void;
  clear: () => void;
}

const PromptInputContext = createContext<PromptInputContextValue | null>(null);

export function usePromptInputContext() {
  const context = useContext(PromptInputContext);
  if (!context) {
    throw new Error('PromptInput components must be used within PromptInput.');
  }
  return context;
}

type PromptInputProps = Omit<HTMLAttributes<HTMLFormElement>, 'onSubmit'> & {
  draftKey?: string;
  files?: FileUIPart[];
  isReading?: boolean;
  onSubmit: (
    message: PromptInputMessage,
    event: FormEvent<HTMLFormElement>,
  ) => boolean | void | Promise<boolean | void>;
};

const NO_FILES: FileUIPart[] = [];

export const PromptInput = ({
  className,
  draftKey,
  files = NO_FILES,
  isReading = false,
  onSubmit,
  children,
  ...props
}: PromptInputProps) => {
  const [text, setText] = useState(() => (draftKey && sessionStorage.getItem(draftKey)) || '');

  useEffect(() => {
    if (draftKey) sessionStorage.setItem(draftKey, text);
  }, [draftKey, text]);

  const canSend = !isReading && (text.trim() !== '' || files.length > 0);

  const contextValue = useMemo(
    () => ({
      text,
      canSend,
      setText,
      clear: () => setText(''),
    }),
    [text, canSend],
  );

  return (
    <PromptInputContext.Provider value={contextValue}>
      <form
        className={cn('space-y-3', className)}
        onSubmit={async (event) => {
          event.preventDefault();
          if (!canSend) return;

          const giveBack = () => setText((typed) => [text, typed].filter(Boolean).join('\n'));
          setText('');

          try {
            const isSent = await onSubmit({ text, files }, event);
            if (isSent === false) giveBack();
          } catch (error) {
            giveBack();
            throw error;
          }
        }}
        {...props}
      >
        {children}
      </form>
    </PromptInputContext.Provider>
  );
};

export const PromptInputTextarea = ({
  className,
  onChange,
  onKeyDown,
  ...props
}: ComponentProps<'textarea'>) => {
  const { text, setText } = usePromptInputContext();

  return (
    <Textarea
      className={cn(
        'min-h-[60px] px-3 py-3 leading-relaxed',
        className,
      )}
      onChange={(event) => {
        setText(event.target.value);
        onChange?.(event);
      }}
      onKeyDown={(event) => {
        if (
          event.key === 'Enter' &&
          !event.shiftKey &&
          !event.nativeEvent.isComposing
        ) {
          event.preventDefault();
          const form = event.currentTarget.form;
          form?.requestSubmit();
        }

        onKeyDown?.(event);
      }}
      value={text}
      {...props}
    />
  );
};

type PromptInputSubmitProps = {
  status?: ChatStatus;
  onStop?: () => void;
  className?: string;
  disabled?: boolean;
  sendTestId?: string;
  stopTestId?: string;
};

export const PromptInputSubmit = ({
  status,
  onStop,
  className,
  disabled,
  sendTestId,
  stopTestId,
}: PromptInputSubmitProps) => {
  const { canSend } = usePromptInputContext();
  const isGenerating = status === 'submitted' || status === 'streaming';

  if (isGenerating) {
    return (
      <Button
        className={className}
        data-testid={stopTestId}
        onClick={onStop}
        aria-label="Stop"
        size="icon-sm"
        type="button"
        variant="secondary"
      >
        <StopIcon className="size-3 fill-current" />
      </Button>
    );
  }

  return (
    <Button
      className={className}
      data-testid={sendTestId}
      disabled={disabled || !canSend}
      aria-label="Send"
      size="icon-sm"
      type="submit"
    >
      <ArrowUpIcon className="size-4" />
    </Button>
  );
};
