'use client';

import { useSyncExternalStore, type ComponentProps } from 'react';
import { cn } from '../../lib/utils';

const MAC_CAPS: Record<string, string> = { mod: '⌘', shift: '⇧', alt: '⌥' };
const PC_CAPS: Record<string, string> = { mod: 'Ctrl' };
const CAPS: Record<string, string> = {
  enter: '↵',
  escape: 'Esc',
  backspace: '⌫',
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
};

const watchNothing = () => () => {};
const readIsMac = () => /Mac|iPhone|iPad|iPod/.test(navigator.platform);
const capitalize = (key: string) => key.charAt(0).toUpperCase() + key.slice(1);

export function toAriaKeys(keys: string | undefined): string | undefined {
  if (!keys) return undefined;
  const names = keys.split('+').map(capitalize).join('+');
  if (!names.startsWith('Mod+')) return names;
  return `${names.replace('Mod', 'Meta')} ${names.replace('Mod', 'Control')}`;
}

interface KbdProps extends ComponentProps<'kbd'> {
  keys: string;
  isOnFill?: boolean;
}

export function Kbd({ keys, isOnFill, className, ...props }: KbdProps) {
  const isMac = useSyncExternalStore(watchNothing, readIsMac, () => true);
  const modifierCaps = isMac ? MAC_CAPS : PC_CAPS;

  return (
    <kbd aria-hidden className={cn('inline-flex shrink-0 gap-1 max-sm:hidden pointer-coarse:hidden', className)} {...props}>
      {keys.split('+').map((key) => (
        <kbd
          className={cn(
            'grid h-5 min-w-5 place-items-center rounded-sm border border-keycap px-1 font-sans text-xs font-medium',
            !isOnFill && 'bg-popover text-muted-foreground',
          )}
          key={key}
        >
          {modifierCaps[key] ?? CAPS[key] ?? capitalize(key)}
        </kbd>
      ))}
    </kbd>
  );
}
