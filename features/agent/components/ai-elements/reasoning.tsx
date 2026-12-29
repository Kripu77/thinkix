'use client';

import { cn } from '@thinkix/ui';
import { CaretDownIcon } from '@phosphor-icons/react';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Streamdown } from 'streamdown';
import { Shimmer } from './shimmer';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './ui/collapsible';

const AUTO_CLOSE_DELAY = 1000;

interface ReasoningContextValue {
  isStreaming: boolean;
  isOpen: boolean;
  seconds: number | null;
}

const ReasoningContext = createContext<ReasoningContextValue>({
  isStreaming: false,
  isOpen: false,
  seconds: null,
});

interface ReasoningProps {
  className?: string;
  isStreaming: boolean;
  children: ReactNode;
}

export function Reasoning({ className, isStreaming, children }: ReasoningProps) {
  const [isOpen, setIsOpen] = useState(isStreaming);
  const [seconds, setSeconds] = useState<number | null>(null);
  const startedAt = useRef<number | null>(null);

  useEffect(() => {
    if (isStreaming) {
      startedAt.current ??= Date.now();
      return;
    }
    if (startedAt.current === null) return;

    const elapsed = Math.ceil((Date.now() - startedAt.current) / 1000);
    startedAt.current = null;
    const timer = setTimeout(() => {
      setSeconds(elapsed);
      setIsOpen(false);
    }, AUTO_CLOSE_DELAY);
    return () => clearTimeout(timer);
  }, [isStreaming]);

  return (
    <ReasoningContext.Provider value={{ isStreaming, isOpen, seconds }}>
      <Collapsible
        className={cn('not-prose', className)}
        onOpenChange={setIsOpen}
        open={isOpen}
      >
        {children}
      </Collapsible>
    </ReasoningContext.Provider>
  );
}

export function ReasoningTrigger() {
  const { isStreaming, isOpen, seconds } = useContext(ReasoningContext);

  return (
    <CollapsibleTrigger className="flex w-full items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground">
      {isStreaming ? (
        <Shimmer>Thinking</Shimmer>
      ) : (
        <p>Thought for {seconds === null ? 'a few seconds' : `${seconds}s`}</p>
      )}
      <CaretDownIcon className={cn('size-3.5 transition-transform duration-150', isOpen && 'rotate-180')} />
    </CollapsibleTrigger>
  );
}

export function ReasoningContent({ children }: { children: string }) {
  return (
    <CollapsibleContent className="mt-2 border-l pl-3 text-xs text-muted-foreground">
      <Streamdown>{children}</Streamdown>
    </CollapsibleContent>
  );
}
