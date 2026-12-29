'use client';

import { BrainIcon } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { Streamdown } from 'streamdown';
import { Trace } from './trace';

export function Reasoning({ isStreaming, children }: { isStreaming: boolean; children?: string }) {
  const [seconds, setSeconds] = useState(0);
  const [chosen, setChosen] = useState<boolean>();

  useEffect(() => {
    if (!isStreaming) return;
    const startedAt = Date.now();
    return () => setSeconds(Math.ceil((Date.now() - startedAt) / 1000));
  }, [isStreaming]);

  const thought = seconds > 0 ? `Thought for ${seconds}s` : 'Thought';
  return (
    <Trace
      Icon={BrainIcon}
      isOpen={chosen ?? isStreaming}
      isRunning={isStreaming}
      onOpenChange={setChosen}
      title={isStreaming ? 'Thinking' : thought}
    >
      {children && (
        // Reversed, so the newest thought stays in view.
        <div className="flex max-h-48 flex-col-reverse overflow-y-auto">
          <Streamdown>{children}</Streamdown>
        </div>
      )}
    </Trace>
  );
}
