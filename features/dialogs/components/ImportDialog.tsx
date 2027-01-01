'use client';

import type { ReactNode } from 'react';
import dynamic from 'next/dynamic';
import type { PlaitElement, PlaitTheme } from '@plait/core';
import { Button, useIsCompact } from '@thinkix/ui';
import { ElementsPreview } from './ElementsPreview';
import { PreviewDialog } from './PreviewDialog';
import { SourceField } from './SourceField';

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
  const canInsert = elements.length > 0 && !error && !isPending;

  return (
    <Preview
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      isPending={isPending}
      status={status}
      preview={<ElementsPreview elements={elements} error={error} isPending={isPending} theme={theme} />}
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
      <SourceField
        label={sourceLabel}
        onSourceChange={onSourceChange}
        onSubmit={canInsert ? onInsert : undefined}
        source={source}
        toolbar={toolbar}
      />
    </Preview>
  );
}
