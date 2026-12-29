'use client';

import { useRef, useState } from 'react';
import { XIcon } from '@phosphor-icons/react';
import { Button, Command, CommandInput } from '@thinkix/ui';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from '@thinkix/ui/components/ui/drawer';
import { useTemplateStore } from '../template-store';
import { useTemplateChoice } from '../use-template-choice';
import { TemplateAbout, TemplateList, TemplatePreview, VersionToggle } from './TemplateParts';

export function TemplateDrawer() {
  const { isOpen, opener, close } = useTemplateStore();
  const searchRef = useRef<HTMLInputElement>(null);
  const [isTyping, setIsTyping] = useState(false);
  const choice = useTemplateChoice({ isPaused: isTyping });
  const { actionLabel, applyTemplate, choose, elements, id, isPending, version } = choice;

  return (
    <Drawer open={isOpen} onOpenChange={close}>
      <DrawerContent className="h-[88dvh]" finalFocus={() => opener}>
        <DrawerTitle className="sr-only">Templates</DrawerTitle>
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
              <div aria-busy={isPending} className="h-[32dvh] shrink-0 overflow-hidden bg-muted/40">
                <TemplatePreview {...choice} />
              </div>
              <DrawerDescription className="border-y px-4 py-3 text-xs" role="status">
                <TemplateAbout {...choice} />
              </DrawerDescription>
            </>
          )}
          <TemplateList onSelect={() => searchRef.current?.blur()} version={version} />
          {!isTyping && (
            <div className="flex gap-3 border-t p-3">
              <VersionToggle {...choice} />
              <Button className="h-11 flex-1" disabled={!elements} onClick={applyTemplate}>
                {actionLabel}
              </Button>
            </div>
          )}
        </Command>
      </DrawerContent>
    </Drawer>
  );
}
