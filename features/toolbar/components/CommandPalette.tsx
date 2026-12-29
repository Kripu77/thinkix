'use client';

import type { ReactNode } from 'react';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@thinkix/ui';

export interface PaletteAction {
  id: string;
  label: string;
  icon?: ReactNode;
  hint?: string;
  keywords?: string[];
  preload?: () => void;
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

export function CommandPalette({ groups, open, onOpenChange }: CommandPaletteProps) {
  const select = (action: PaletteAction) => {
    onOpenChange(false);
    action.run();
  };

  const preload = (id: string) => {
    const actions = groups.flatMap((group) => group.actions);
    actions.find((action) => action.id === id)?.preload?.();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="top-[18%] max-w-xl translate-y-0 gap-0 overflow-hidden bg-popover p-0 [&>button]:hidden"
        data-testid="command-palette"
      >
        <DialogTitle className="sr-only">Commands</DialogTitle>
        <DialogDescription className="sr-only">Search for a tool, a board or an action.</DialogDescription>
        <Command label="Commands" onValueChange={preload}>
          <CommandInput className="h-11 text-base" placeholder="Search tools, boards and actions" />
          <CommandList>
            <CommandEmpty>Nothing found.</CommandEmpty>
            {groups.map(({ heading, actions }) => (
              <CommandGroup heading={heading} key={heading}>
                {actions.map((action) => (
                  <CommandItem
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
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
