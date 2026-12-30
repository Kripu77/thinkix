'use client';

import { useRef, type KeyboardEvent, type MouseEvent } from 'react';
import { CaretLeftIcon, CheckIcon } from '@phosphor-icons/react';
import { ATTACHED_ELEMENT_CLASS_NAME } from '@plait/core';
import {
  Badge,
  Button,
  Command as CommandMenu,
  CommandEmpty,
  CommandFooter,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Kbd,
  cn,
} from '@thinkix/ui';
import { MAIN_GROUPS, PAGES, type Command, type Page } from './use-commands';

export interface PaletteView {
  isOpen: boolean;
  page: Page | null;
  search: string;
}

interface CommandPaletteProps {
  commands: Command[];
  view: PaletteView;
  onViewChange: (view: PaletteView) => void;
}

const keepSearchFocused = (event: MouseEvent) => event.preventDefault();

function getGroups({ page, search }: PaletteView) {
  if (page) return [page];
  return search.trim() ? [...MAIN_GROUPS, ...PAGES] : MAIN_GROUPS;
}

export function CommandPalette({ commands, view, onViewChange }: CommandPaletteProps) {
  const { isOpen, page, search } = view;
  const inputRef = useRef<HTMLInputElement>(null);
  const focusBefore = useRef<Element | null>(null);

  const close = () => onViewChange({ ...view, isOpen: false });
  const goBack = () => onViewChange({ isOpen: true, page: null, search: '' });

  const select = (command: Command) => {
    close();
    command.run();
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Backspace' && page && !search && !event.repeat) goBack();
  };

  return (
    <Dialog open={isOpen} onOpenChange={close}>
      <DialogContent
        className={cn(
          ATTACHED_ELEMENT_CLASS_NAME,
          'top-[16%] max-w-xl translate-y-0 gap-0 overflow-hidden p-0 compact:top-3 [&>button]:hidden pointer-coarse:[&>button]:top-0.5 pointer-coarse:[&>button]:grid',
        )}
        data-testid="command-palette"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const isFocusTaken = document.activeElement !== document.body;
          if (!isFocusTaken && focusBefore.current instanceof HTMLElement) focusBefore.current.focus({ preventScroll: true });
        }}
        onEscapeKeyDown={(event) => {
          if (!page) return;
          event.preventDefault();
          goBack();
        }}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          focusBefore.current = document.activeElement;
          inputRef.current?.focus();
        }}
      >
        <DialogTitle className="sr-only">{page ?? 'Commands'}</DialogTitle>
        <DialogDescription className="sr-only">
          {page ? 'Press Escape to go back to all commands.' : 'Search for a tool, a board or an action.'}
        </DialogDescription>
        <CommandMenu label={page ?? 'Commands'} onKeyDown={handleKeyDown}>
          <CommandInput
            className="pointer-coarse:pr-8"
            icon={
              page && (
                <Button
                  aria-label="Back"
                  className="-mx-1.5 pointer-coarse:-mx-3"
                  onClick={goBack}
                  onMouseDown={keepSearchFocused}
                  size="icon-sm"
                  tabIndex={-1}
                  variant="ghost"
                >
                  <CaretLeftIcon />
                </Button>
              )
            }
            onValueChange={(value) => onViewChange({ ...view, search: value })}
            placeholder={page ? `Search ${page.toLowerCase()}` : 'Search tools, boards and actions'}
            ref={inputRef}
            value={search}
          />
          <CommandList key={page} onMouseDown={keepSearchFocused}>
            <CommandEmpty>Nothing found.</CommandEmpty>
            {getGroups(view).map((group) => (
              <CommandGroup heading={group} key={group}>
                {commands
                  .filter((command) => command.group === group)
                  .map((command) => (
                    <CommandItem
                      key={command.id}
                      keywords={[command.label, group, command.keywords ?? '']}
                      onSelect={() => select(command)}
                      shortcut={command.keys}
                      value={command.id}
                    >
                      {command.icon}
                      <span className="truncate">{command.label}</span>
                      {command.tag && <Badge>{command.tag}</Badge>}
                      <span className="flex-1" />
                      {command.isCurrent && <CheckIcon aria-label="Current" />}
                    </CommandItem>
                  ))}
              </CommandGroup>
            ))}
          </CommandList>
          <CommandFooter>
            <span>
              <Kbd keys="ArrowUp+ArrowDown" /> Move
            </span>
            <span>
              <Kbd keys="enter" /> Open
            </span>
            <span>
              <Kbd keys="escape" /> {page ? 'Back' : 'Close'}
            </span>
          </CommandFooter>
        </CommandMenu>
      </DialogContent>
    </Dialog>
  );
}
