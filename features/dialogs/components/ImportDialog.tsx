'use client';

import { useId, type KeyboardEvent, type ReactNode } from 'react';
import type { PlaitElement, PlaitTheme } from '@plait/core';
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@thinkix/ui';
import { BoardPreview } from '@/features/board/components/BoardPreview';

interface ImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  sourceLabel: string;
  source: string;
  onSourceChange: (source: string) => void;
  toolbar?: ReactNode;
  elements: PlaitElement[];
  theme: PlaitTheme;
  status?: string;
  error?: string | null;
  isPending?: boolean;
  onInsert: () => void;
}

export function ImportDialog({
  open,
  onOpenChange,
  title,
  description,
  sourceLabel,
  source,
  onSourceChange,
  toolbar,
  elements,
  theme,
  status,
  error,
  isPending = false,
  onInsert,
}: ImportDialogProps) {
  const sourceId = useId();
  const canInsert = elements.length > 0 && !error && !isPending;

  const handleKeyDown = (event: KeyboardEvent) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      if (canInsert) onInsert();
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[min(720px,90dvh)] max-w-5xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b px-5 py-4 pr-12">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="grid min-h-0 flex-1 grid-rows-2 md:grid-cols-[2fr_3fr] md:grid-rows-1">
          <div className="flex min-h-0 flex-col border-b md:border-r md:border-b-0">
            <div className="flex h-11 shrink-0 items-center justify-between gap-2 pr-2 pl-5">
              <label htmlFor={sourceId} className="text-xs font-medium text-muted-foreground">
                {sourceLabel}
              </label>
              {toolbar}
            </div>
            <textarea
              id={sourceId}
              className="min-h-0 flex-1 resize-none bg-transparent px-5 pb-4 font-mono text-[13px] leading-relaxed outline-none"
              value={source}
              onChange={(event) => onSourceChange(event.target.value)}
              onKeyDown={handleKeyDown}
              spellCheck={false}
            />
          </div>

          <div className="relative min-h-0 overflow-hidden bg-muted/40" aria-busy={isPending}>
            {elements.length > 0 && !error ? (
              <BoardPreview elements={elements} theme={theme} />
            ) : (
              <p className="grid h-full place-items-center px-8 text-center text-sm text-muted-foreground">
                {!error && (isPending ? 'Drawing the preview' : 'The preview appears here')}
              </p>
            )}
            {error && (
              <pre
                role="alert"
                className="absolute inset-x-4 top-4 max-h-[60%] overflow-auto rounded-lg border border-destructive/30 bg-popover p-3 font-mono text-xs whitespace-pre-wrap text-destructive"
              >
                {error}
              </pre>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t px-5 py-3">
          <p className="min-w-0 truncate text-xs text-muted-foreground">{status}</p>
          <div className="flex shrink-0 gap-2">
            <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={onInsert} disabled={!canInsert} aria-keyshortcuts="Meta+Enter Control+Enter">
              Insert on board
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
