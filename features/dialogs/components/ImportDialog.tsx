'use client';

import { useId, type KeyboardEvent, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import type { PlaitElement, PlaitTheme } from '@plait/core';
import { Button, Textarea, useIsCompact } from '@thinkix/ui';
import { BoardPreview } from '@/features/board/components/BoardPreview';
import { isShortcut } from '@/features/board/utils/keyboard';
import { PreviewDialog } from './PreviewDialog';

const PreviewDrawer = dynamic(() => import('./PreviewDrawer').then((module) => module.PreviewDrawer), { ssr: false });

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
  const isCompact = useIsCompact();
  const Preview = isCompact ? PreviewDrawer : PreviewDialog;
  const sourceId = useId();
  const canInsert = elements.length > 0 && !error && !isPending;

  const handleKeyDown = (event: KeyboardEvent) => {
    if (!isShortcut('mod+enter', event.nativeEvent)) return;
    event.preventDefault();
    if (canInsert) onInsert();
  };

  return (
    <Preview
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      isPending={isPending}
      status={status}
      preview={
        <>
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
        </>
      }
      action={
        <Button
          size="sm"
          onClick={onInsert}
          disabled={!canInsert}
          aria-keyshortcuts="Meta+Enter Control+Enter"
          aria-label="Insert on board"
        >
          {isCompact ? 'Insert' : 'Insert on board'}
        </Button>
      }
    >
      <div className="flex min-h-11 shrink-0 items-center justify-between gap-2 pr-2 pl-5">
        <label htmlFor={sourceId} className="text-xs font-medium text-muted-foreground">
          {sourceLabel}
        </label>
        {toolbar}
      </div>
      <Textarea
        id={sourceId}
        className="min-h-0 flex-1 px-5 pb-4 font-mono text-[13px] leading-relaxed pointer-coarse:text-[16px]"
        value={source}
        onChange={(event) => onSourceChange(event.target.value)}
        onKeyDown={handleKeyDown}
        spellCheck={false}
      />
    </Preview>
  );
}
