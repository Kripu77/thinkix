"use client"

import * as React from "react"
import * as TooltipPrimitive from "@radix-ui/react-tooltip"

import { cn } from "../../lib/utils"
import { Button } from "./button"
import { Kbd, toAriaKeys } from "./kbd"

function TooltipProvider({
  delayDuration = 0,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Provider>) {
  return (
    <TooltipPrimitive.Provider
      data-slot="tooltip-provider"
      delayDuration={delayDuration}
      {...props}
    />
  )
}

function Tooltip({
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Root>) {
  return (
    <TooltipPrimitive.Root data-slot="tooltip" {...props} />
  )
}

function TooltipTrigger({
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Trigger>) {
  return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />
}

function TooltipContent({
  className,
  sideOffset = 6,
  children,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Content>) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        data-slot="tooltip-content"
        sideOffset={sideOffset}
        className={cn(
          "z-90 w-fit rounded-sm bg-foreground px-2 py-1 text-xs font-medium text-background motion-popup data-[state=instant-open]:animate-none",
          className
        )}
        {...props}
      >
        {children}
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  )
}

interface HintProps {
  label: string
  shortcut?: string
  side?: "top" | "bottom"
  isHintOff?: boolean
  children: React.ReactElement
}

function Hint({ label, shortcut, side = "bottom", isHintOff, children }: HintProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild aria-keyshortcuts={toAriaKeys(shortcut)}>
        {children}
      </TooltipTrigger>
      {!isHintOff && (
        <TooltipContent className="flex items-center gap-2" side={side}>
          {label}
          {shortcut && <Kbd isOnFill keys={shortcut} />}
        </TooltipContent>
      )}
    </Tooltip>
  )
}

type HintButtonProps = Omit<HintProps, "children"> & React.ComponentProps<typeof Button>

function HintButton({ label, shortcut, side, isHintOff, ...props }: HintButtonProps) {
  return (
    <Hint label={label} shortcut={shortcut} side={side} isHintOff={isHintOff}>
      <Button aria-label={label} size="icon-sm" variant="ghost" {...props} />
    </Hint>
  )
}

export { Hint, HintButton, Tooltip, TooltipTrigger, TooltipContent, TooltipProvider }
