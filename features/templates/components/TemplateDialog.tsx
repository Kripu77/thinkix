'use client';

import type { KeyboardEvent } from 'react';
import { Button, Command, CommandInput } from '@thinkix/ui';
import { PreviewDialog } from '@/features/dialogs/components/PreviewDialog';
import { getReturnFocus, useTemplateStore } from '../template-store';
import { useTemplateChoice } from '../use-template-choice';
import { TemplateAbout, TemplateList, TemplatePreview, VersionToggle } from './TemplateParts';

export function TemplateDialog() {
  const { isOpen, close } = useTemplateStore();
  const choice = useTemplateChoice();
  const { actionLabel, applyTemplate, choose, elements, id, isPending, title, version } = choice;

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
        const opener = getReturnFocus();
        if (opener) opener.focus();
      }}
      title={title}
      description="Start from a finished board and change what you need."
      columns="md:grid-cols-[16rem_1fr]"
      preview={<TemplatePreview {...choice} />}
      isPending={isPending}
      status={<TemplateAbout {...choice} />}
      options={<VersionToggle {...choice} />}
      action={
        <Button size="sm" onClick={applyTemplate} disabled={!elements}>
          {actionLabel}
          <kbd aria-hidden className="font-sans opacity-60">
            ↵
          </kbd>
        </Button>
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
