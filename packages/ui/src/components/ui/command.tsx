'use client';

import type { ComponentProps, ReactNode } from 'react';
import { Command as CommandPrimitive } from 'cmdk';
import { MagnifyingGlassIcon } from '@phosphor-icons/react';
import { cn } from '../../lib/utils';
import { Kbd, toAriaKeys } from './kbd';

export { CommandPrimitive };

function matchWords(_: string, search: string, keywords: string[] = []): number {
  const text = keywords.join(' ').toLowerCase();
  const words = search.toLowerCase().split(/\s+/);
  return words.every((word) => text.includes(word)) ? 1 : 0;
}

export function Command(props: ComponentProps<typeof CommandPrimitive>) {
  return <CommandPrimitive filter={matchWords} loop {...props} />;
}

export function CommandInput({
  className,
  icon,
  ...props
}: ComponentProps<typeof CommandPrimitive.Input> & { icon?: ReactNode }) {
  return (
    <div className="flex h-12 items-center gap-3 border-b px-4">
      {icon || <MagnifyingGlassIcon className="size-4 shrink-0 text-muted-foreground" />}
      <CommandPrimitive.Input
        className={cn(
          'h-full w-full bg-transparent text-base outline-none placeholder:text-muted-foreground pointer-coarse:text-[16px]',
          className,
        )}
        {...props}
      />
    </div>
  );
}

export function CommandList({ className, ...props }: ComponentProps<typeof CommandPrimitive.List>) {
  return (
    <CommandPrimitive.List
      className={cn(
        'no-scrollbar max-h-[min(26rem,46dvh)] scroll-pt-9 scroll-pb-6 overflow-y-auto mask-b-from-[calc(100%-1.5rem)] px-2 pb-6',
        className,
      )}
      {...props}
    />
  );
}

export function CommandEmpty(props: ComponentProps<typeof CommandPrimitive.Empty>) {
  return <CommandPrimitive.Empty className="px-3 py-10 text-center text-sm text-muted-foreground" {...props} />;
}

export function CommandGroup(props: ComponentProps<typeof CommandPrimitive.Group>) {
  return (
    <CommandPrimitive.Group
      className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pt-4 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground"
      {...props}
    />
  );
}

export function CommandItem({
  className,
  shortcut,
  children,
  ...props
}: ComponentProps<typeof CommandPrimitive.Item> & { shortcut?: string }) {
  return (
    <CommandPrimitive.Item
      aria-keyshortcuts={toAriaKeys(shortcut)}
      className={cn(
        'flex h-10 cursor-default items-center gap-3 rounded-md px-2.5 text-sm select-none data-[selected=true]:bg-highlight pointer-coarse:h-11 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground data-[selected=true]:[&_svg]:text-foreground',
        className,
      )}
      {...props}
    >
      {children}
      {shortcut && <Kbd className="ml-auto pl-4" keys={shortcut} />}
    </CommandPrimitive.Item>
  );
}

export function CommandFooter(props: ComponentProps<'div'>) {
  return (
    <div
      className="flex h-10 items-center gap-5 border-t px-4 text-xs text-muted-foreground pointer-coarse:hidden [&>span]:flex [&>span]:items-center [&>span]:gap-2"
      {...props}
    />
  );
}
