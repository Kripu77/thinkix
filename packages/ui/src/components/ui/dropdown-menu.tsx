"use client"

import * as React from "react"
import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu"
import { CaretRightIcon, CheckIcon } from '@phosphor-icons/react'
import { cn } from "../../lib/utils"
import { Kbd, toAriaKeys } from "./kbd"

const CONTENT_CLASS =
  "z-50 max-h-(--radix-dropdown-menu-content-available-height) min-w-44 overflow-x-hidden overflow-y-auto rounded-lg bg-popover p-1 text-popover-foreground shadow-menu motion-popup"
const ITEM_CLASS =
  "relative flex cursor-default select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none focus:bg-highlight data-[disabled]:pointer-events-none data-[disabled]:opacity-45 pointer-coarse:min-h-11 [&_svg]:size-4 [&_svg]:shrink-0"

export const DropdownMenu = DropdownMenuPrimitive.Root
export const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger
export const DropdownMenuPortal = DropdownMenuPrimitive.Portal
export const DropdownMenuSub = DropdownMenuPrimitive.Sub
export const DropdownMenuRadioGroup = DropdownMenuPrimitive.RadioGroup

export function DropdownMenuSubTrigger({
  className,
  shortcut,
  children,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.SubTrigger> & { shortcut?: string }) {
  return (
    <DropdownMenuPrimitive.SubTrigger
      aria-keyshortcuts={toAriaKeys(shortcut)}
      className={cn(ITEM_CLASS, "data-[state=open]:bg-highlight", className)}
      {...props}
    >
      {children}
      <span className="ml-auto flex items-center gap-2 pl-6">
        {shortcut && <Kbd keys={shortcut} />}
        <CaretRightIcon />
      </span>
    </DropdownMenuPrimitive.SubTrigger>
  )
}

export function DropdownMenuSubContent({
  className,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.SubContent>) {
  // Two menus side by side do not fit on a phone, so the second covers the first.
  const sideOffset = window.innerWidth < 640 ? -48 : 6
  return (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.SubContent
        className={cn(CONTENT_CLASS, className)}
        sideOffset={sideOffset}
        collisionPadding={8}
        {...props}
      />
    </DropdownMenuPrimitive.Portal>
  )
}

export function DropdownMenuContent({
  className,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Content>) {
  return (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.Content
        className={cn(CONTENT_CLASS, className)}
        sideOffset={6}
        collisionPadding={8}
        {...props}
      />
    </DropdownMenuPrimitive.Portal>
  )
}

export function DropdownMenuItem({
  className,
  variant = "default",
  shortcut,
  children,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Item> & {
  variant?: "default" | "destructive"
  shortcut?: string
}) {
  return (
    <DropdownMenuPrimitive.Item
      aria-keyshortcuts={toAriaKeys(shortcut)}
      className={cn(
        ITEM_CLASS,
        variant === "destructive" &&
          "text-destructive focus:text-destructive [&_svg]:text-destructive",
        className
      )}
      {...props}
    >
      {shortcut ? (
        <>
          {children}
          <Kbd className="ml-auto pl-6" keys={shortcut} />
        </>
      ) : (
        children
      )}
    </DropdownMenuPrimitive.Item>
  )
}

export function DropdownMenuRadioItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.RadioItem>) {
  return (
    <DropdownMenuPrimitive.RadioItem className={cn(ITEM_CLASS, className)} {...props}>
      {children}
      <DropdownMenuPrimitive.ItemIndicator className="ml-auto pl-4">
        <CheckIcon />
      </DropdownMenuPrimitive.ItemIndicator>
    </DropdownMenuPrimitive.RadioItem>
  )
}

export function DropdownMenuLabelItem({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("px-2 pt-1.5 pb-1 text-xs text-muted-foreground", className)}
      {...props}
    />
  )
}

export function DropdownMenuSeparator({
  className,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Separator>) {
  return (
    <DropdownMenuPrimitive.Separator
      className={cn("-mx-1 my-1 h-px bg-border", className)}
      {...props}
    />
  )
}
