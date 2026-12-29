'use client';

import { useEffect, useRef, useState } from 'react';
import { XIcon } from '@phosphor-icons/react';
import { Button, Command, CommandInput } from '@thinkix/ui';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from '@thinkix/ui/components/ui/drawer';
import { getReturnFocus, useTemplateStore } from '../template-store';
import { useTemplateChoice } from '../use-template-choice';
import { TemplateList, TemplateOptions, TemplatePreview } from './TemplateParts';

function DrawerGallery() {
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [isTyping, setIsTyping] = useState(false);
  const choice = useTemplateChoice({ isPaused: isTyping });
  const { about, actionLabel, applyTemplate, canApply, choose, id, isPending, own, template, title, version } = choice;

  useEffect(() => {
    if (!isTyping) listRef.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
  }, [isTyping]);

  return (
    <>
      <DrawerTitle className="sr-only">{title}</DrawerTitle>
      <Command
        className="flex min-h-0 flex-1 flex-col"
        disablePointerSelection
        label="Templates"
        onValueChange={choose}
        value={id}
      >
        <div className="relative">
          <CommandInput
            className="h-12 pr-10"
            enterKeyHint="search"
            onBlur={() => setIsTyping(false)}
            onFocus={() => setIsTyping(true)}
            placeholder="Search templates"
            ref={searchRef}
          />
          <DrawerClose
            aria-label="Close"
            className="absolute top-0.5 right-1"
            render={<Button className="size-11" size="icon" variant="ghost" />}
          >
            <XIcon />
          </DrawerClose>
        </div>
        {!isTyping && (
          <>
            <div
              aria-busy={isPending}
              className="mx-4 mt-4 h-[32dvh] max-h-55 min-h-37.5 shrink-0 overflow-hidden rounded-xl border border-edge bg-background"
            >
              <TemplatePreview {...choice} />
            </div>
            <DrawerDescription className="min-h-14 border-b px-4 py-3 text-xs" role="status">
              {template && <span className="sr-only">{template.name}. </span>}
              {about}
            </DrawerDescription>
          </>
        )}
        <TemplateList onSelect={() => searchRef.current?.blur()} own={own} ref={listRef} version={version} />
        {!isTyping && (
          <div className="flex gap-3 border-t p-3">
            <TemplateOptions {...choice} />
            <Button className="h-12 flex-1" disabled={!canApply} onClick={applyTemplate}>
              {actionLabel}
            </Button>
          </div>
        )}
      </Command>
    </>
  );
}

export function TemplateDrawer() {
  const { isOpen, close } = useTemplateStore();
  return (
    <Drawer open={isOpen} onOpenChange={close}>
      <DrawerContent className="h-[calc(100dvh-6rem)]" finalFocus={getReturnFocus}>
        <DrawerGallery />
      </DrawerContent>
    </Drawer>
  );
}
