'use client';

import type { KeyboardEvent } from 'react';
import { Button, Command, CommandInput } from '@thinkix/ui';
import { PreviewDialog } from '@/features/dialogs/components/PreviewDialog';
import { useTemplateStore } from '../template-store';
import { useTemplateChoice } from '../use-template-choice';
import { TemplateAbout, TemplateList, TemplatePreview, VersionToggle } from './TemplateParts';

export function TemplateDialog() {
  const { isOpen, opener, close } = useTemplateStore();
  const choice = useTemplateChoice();
  const { actionLabel, applyTemplate, choose, elements, id, isPending, version } = choice;

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (!event.repeat) applyTemplate();
  };

  return (
    <PreviewDialog
      open={isOpen}
      onOpenChange={close}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        opener?.focus();
      }}
      title="Templates"
      description="Everything in them can be moved, edited or deleted."
      preview={<TemplatePreview {...choice} />}
      isPending={isPending}
      status={<TemplateAbout {...choice} />}
      actions={
        <>
          <VersionToggle {...choice} />
          <Button size="sm" onClick={applyTemplate} disabled={!elements}>
            {actionLabel}
          </Button>
        </>
      }
    >
      <Command
        className="flex min-h-0 flex-1 flex-col"
        disablePointerSelection
        label="Templates"
        onKeyDown={handleKeyDown}
        onValueChange={choose}
        value={id}
      >
        <CommandInput placeholder="Search templates" />
        <TemplateList version={version} />
      </Command>
    </PreviewDialog>
  );
}
