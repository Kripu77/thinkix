'use client';

import { createContext, use, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { animate, mix, useMotionValue, usePresence, useTransform } from 'motion/react';
import * as m from 'motion/react-m';
import { Dialog as DialogPrimitive, DropdownMenu as MenuPrimitive } from 'radix-ui';
import { spring } from '../../lib/spring';
import { useIsCompact } from '../../lib/use-is-compact';
import { cn } from '../../lib/utils';
import { Drawer, DrawerContent } from './drawer';
import { useGlow } from './glow';
import { Kbd, toAriaKeys } from './kbd';

const SHADOW_ROOM = -60;
const EDGE = 8;
const SURFACE = 'z-50 overflow-hidden rounded-xl bg-popover text-popover-foreground shadow-menu outline-none';

interface PanelProps {
  opener: Element;
  point?: { x: number; y: number };
  label: string;
  onClose: () => unknown;
  className?: string;
  children: ReactNode;
}

const readBox = (opener: Element, point?: PanelProps['point']) =>
  point ? new DOMRect(point.x, point.y, 24, 24) : opener.getBoundingClientRect();

const keepFocus = (event: Event) => event.preventDefault();

const ignoreMessages = (event: Event) => {
  if (event.target instanceof Element && event.target.closest('[data-sonner-toaster]')) event.preventDefault();
};

// Or Enter in a field also presses the opener, which has focus by then.
const keepEnterInField = (event: ReactKeyboardEvent) => {
  if (event.key === 'Enter' && event.target instanceof HTMLInputElement) event.preventDefault();
};

function useGrowth(from: DOMRect, opener: Element) {
  const ref = useRef<HTMLDivElement>(null);
  const edges = useRef([0, 0, 0, 0]);
  const share = useMotionValue(0);
  const [isPresent, leave] = usePresence();

  useEffect(() => {
    const { activeElement } = document;
    const isInside = ref.current?.contains(activeElement);
    if (isPresent) {
      if (!isInside) (ref.current?.querySelector('input') ?? ref.current)?.focus({ preventScroll: true });
      return;
    }
    if ((isInside || activeElement === document.body) && opener instanceof HTMLElement) opener.focus({ preventScroll: true });
  }, [isPresent, opener]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const box = ref.current?.getBoundingClientRect();
      if (box) edges.current = [from.top - box.top, box.right - from.right, box.bottom - from.bottom, from.left - box.left];
      animate(share, isPresent ? 1 : 0, { ...spring(560, 41), onComplete: () => isPresent || leave() });
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPresent]);

  const clipPath = useTransform(share, (at) =>
    at === 1 ? 'none' : `inset(${edges.current.map((edge) => `${mix(edge, SHADOW_ROOM, at)}px`).join(' ')} round 12px)`,
  );
  return { ref, isLeaving: !isPresent, style: { clipPath, opacity: useTransform(share, [0, 0.2], [0, 1]) }, inner: useTransform(share, [0.25, 0.7], [0, 1]) };
}

const WAITS = 'flex-[0_1_auto]';

interface GrowingPanelProps extends PanelProps {
  role?: 'dialog' | 'alertdialog';
  hasRoomToGrow?: boolean;
  onEscape?: (event: KeyboardEvent) => void;
}

export function Panel({ opener, point, label, onClose, onEscape, className, children, role = 'dialog', hasRoomToGrow = false }: GrowingPanelProps) {
  const isCompact = useIsCompact();
  const [box] = useState(() => readBox(opener, point));
  const { ref, isLeaving, style, inner } = useGrowth(box, opener);

  if (isCompact) {
    return (
      <Drawer
        onOpenChange={(isOpen, { reason, event }) => {
          if (isOpen) return;
          if (reason === 'escape-key') onEscape?.(event as KeyboardEvent);
          if (!event.defaultPrevented) onClose();
        }}
        open
      >
        <DrawerContent aria-label={label} className="max-h-[calc(100dvh-3rem)]" finalFocus={() => opener as HTMLElement} role={role}>{children}</DrawerContent>
      </Drawer>
    );
  }
  return (
    <DialogPrimitive.Root modal={false} onOpenChange={(isOpen) => !isOpen && onClose()} open>
      <DialogPrimitive.Portal forceMount>
        <div className="pointer-events-none fixed inset-2 z-50 flex">
          <span className={WAITS} style={{ width: box.x - EDGE }} />
          <div className="flex h-full shrink-0 flex-col">
            <span className={WAITS} style={{ height: box.y - EDGE }} />
            <DialogPrimitive.Content
              aria-describedby={undefined}
              asChild
              forceMount
              onCloseAutoFocus={keepFocus}
              onEscapeKeyDown={onEscape}
              onFocusOutside={keepFocus}
              onKeyDown={keepEnterInField}
              onPointerDownOutside={ignoreMessages}
            >
              <m.div className={cn(SURFACE, 'pointer-events-auto flex max-h-full shrink-0 flex-col', className)} inert={isLeaving} layout={hasRoomToGrow} ref={ref} role={role} style={style} transition={{ layout: spring(260, 32) }}>
                <DialogPrimitive.Title className="sr-only">{label}</DialogPrimitive.Title>
                <m.div className="flex min-h-0 flex-col" layout={hasRoomToGrow && 'position'} style={{ opacity: inner }} transition={{ layout: spring(260, 32) }}>{children}</m.div>
              </m.div>
            </DialogPrimitive.Content>
          </div>
        </div>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

const MenuGlow = createContext<ReturnType<typeof useGlow> | null>(null);

export function PanelMenu({ opener, point, label, onClose, className, children }: PanelProps) {
  const box = readBox(opener, point);
  const { ref, isLeaving, style, inner } = useGrowth(box, opener);
  const glow = useGlow();

  return (
    <MenuPrimitive.Root modal={false} onOpenChange={(isOpen) => !isOpen && onClose()} open>
      <MenuPrimitive.Trigger asChild>
        <span aria-hidden className="pointer-events-none fixed" style={{ left: box.x, top: box.y, width: box.width, height: box.height }} />
      </MenuPrimitive.Trigger>
      <MenuPrimitive.Portal forceMount>
        <MenuPrimitive.Content
          align="start"
          asChild
          collisionPadding={8}
          forceMount
          onCloseAutoFocus={keepFocus}
          onPointerDownOutside={ignoreMessages}
          sideOffset={-box.height}
        >
          <m.div aria-label={label} className={cn(SURFACE, 'w-52 p-1', className)} inert={isLeaving} ref={ref} style={style} {...glow.listProps}>
            <m.div style={{ opacity: inner }}>
              <MenuGlow value={glow}>{children}</MenuGlow>
            </m.div>
          </m.div>
        </MenuPrimitive.Content>
      </MenuPrimitive.Portal>
    </MenuPrimitive.Root>
  );
}

interface PanelMenuItemProps {
  label: string;
  itemKey?: string;
  icon?: ReactNode;
  end?: ReactNode;
  keys?: string;
  isDanger?: boolean;
  onSelect: () => void;
}

export function PanelMenuItem({ label, itemKey = label, icon, end, keys, isDanger, onSelect }: PanelMenuItemProps) {
  const glow = use(MenuGlow);
  return (
    <MenuPrimitive.Item
      aria-keyshortcuts={toAriaKeys(keys)}
      className={cn(
        'relative isolate flex min-h-8 cursor-default items-center gap-2.5 rounded-md px-2 py-1 text-sm outline-none select-none pointer-coarse:min-h-11 [&_svg]:size-4 [&_svg]:shrink-0',
        isDanger && 'text-destructive',
      )}
      onSelect={onSelect}
      textValue={label}
      {...glow?.getItemProps(itemKey)}
    >
      {glow?.getGlow(itemKey)}
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {end}
      {keys && <Kbd keys={keys} />}
    </MenuPrimitive.Item>
  );
}

export const PanelMenuLine = () => <MenuPrimitive.Separator className="mx-1 my-1 h-px bg-border" />;
