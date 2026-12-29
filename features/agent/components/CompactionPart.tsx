'use client';

import { NotepadIcon } from '@phosphor-icons/react';
import type { TextUIPart } from 'ai';
import { Trace } from './ai-elements/trace';

export function CompactionPart({ part, isActive }: { part: TextUIPart; isActive: boolean }) {
  if (part.text) {
    return (
      <div className="flex w-full items-center gap-2 py-1 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        <NotepadIcon aria-hidden className="size-4 shrink-0" />
        Earlier messages summarised
        <span className="h-px flex-1 bg-border" />
      </div>
    );
  }

  const isRunning = isActive && part.state === 'streaming';
  return isRunning ? <Trace Icon={NotepadIcon} isRunning title="Summarising our chat so we can keep going" /> : null;
}
