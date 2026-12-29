'use client';

import type { ReactNode } from 'react';
import { Command } from 'cmdk';
import { MagnifyingGlassIcon } from '@phosphor-icons/react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@thinkix/ui';

export interface PaletteAction {
  id: string;
  label: string;
  icon?: ReactNode;
  hint?: string;
  keywords?: string[];
  run: () => void;
}

export interface PaletteGroup {
  heading: string;
  actions: PaletteAction[];
}

interface CommandPaletteProps {
  groups: PaletteGroup[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

// The built-in match accepts scattered letters, so "dark" would pick "Markdown to mind map" first.
function matchWords(_: string, search: string, keywords: string[] = []): number {
  const text = keywords.join(' ').toLowerCase();
  const words = search.toLowerCase().split(/\s+/);
  return words.every((word) => text.includes(word)) ? 1 : 0;
}

export function CommandPalette({ groups, open, onOpenChange }: CommandPaletteProps) {
  const select = (action: PaletteAction) => {
    onOpenChange(false);
    action.run();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="top-[18%] max-w-xl translate-y-0 gap-0 overflow-hidden bg-popover p-0 [&>button]:hidden"
        data-testid="command-palette"
      >
        <DialogTitle className="sr-only">Commands</DialogTitle>
        <DialogDescription className="sr-only">Search for a tool, a board or an action.</DialogDescription>
        <Command filter={matchWords} label="Commands" loop>
          <div className="flex items-center gap-2 border-b px-3">
            <MagnifyingGlassIcon className="size-4 shrink-0 text-muted-foreground" />
            <Command.Input
              className="h-11 w-full bg-transparent text-base outline-none placeholder:text-muted-foreground"
              placeholder="Search tools, boards and actions"
            />
          </div>
          <Command.List className="max-h-[min(22rem,60dvh)] scroll-py-1 overflow-y-auto p-1">
            <Command.Empty className="px-3 py-8 text-center text-sm text-muted-foreground">Nothing found.</Command.Empty>
            {groups.map(({ heading, actions }) => (
              <Command.Group
                className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-2xs [&_[cmdk-group-heading]]:text-muted-foreground"
                heading={heading}
                key={heading}
              >
                {actions.map((action) => (
                  <Command.Item
                    className="flex h-8 cursor-default items-center gap-2 rounded-sm px-2 text-sm select-none data-[selected=true]:bg-accent max-sm:h-11 [&_svg]:size-4 [&_svg]:shrink-0"
                    key={action.id}
                    keywords={[action.label, heading, ...(action.keywords ?? [])]}
                    onSelect={() => select(action)}
                    value={action.id}
                  >
                    {action.icon}
                    <span className="truncate">{action.label}</span>
                    {action.hint && (
                      <kbd className="ml-auto pl-4 font-mono text-2xs text-muted-foreground">{action.hint}</kbd>
                    )}
                  </Command.Item>
                ))}
              </Command.Group>
            ))}
          </Command.List>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
